/**
 * In-memory stand-in for the parts of `firebase/firestore` the app uses.
 * Tests can therefore check what ends up in the database instead of which SDK calls were made.
 * Security rules are not enforced here; firestore-tests/ covers those.
 */
const documents = new Map();
const listeners = new Set();
const pendingFailures = [];
let nextId = 1;
let offline = false;
let pendingWrites = false;

export class Timestamp {
  constructor(millis) {
    this.millis = millis;
  }
  static now() {
    return new Timestamp(Date.now());
  }
  static fromMillis(millis) {
    return new Timestamp(millis);
  }
  toMillis() {
    return this.millis;
  }
}

const SERVER_TIMESTAMP = Symbol('serverTimestamp');
const DELETE_FIELD = Symbol('deleteField');
class ArrayUnion {
  constructor(values) {
    this.values = values;
  }
}

class ArrayRemove {
  constructor(values) {
    this.values = values;
  }
}

const isPlainObject = (value) =>
  value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;

const clone = (value) => {
  if (Array.isArray(value)) return value.map(clone);
  if (!isPlainObject(value)) return value;
  return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, clone(entry)]));
};

const resolve = (value, previous) => {
  if (value === undefined) throw new Error('Unsupported field value: undefined');
  if (value === SERVER_TIMESTAMP) return Timestamp.now();
  if (value instanceof ArrayUnion) {
    const base = Array.isArray(previous) ? previous : [];
    return [...base, ...value.values.filter((entry) => !base.includes(entry))];
  }
  if (value instanceof ArrayRemove) {
    return (previous ?? []).filter((entry) => !value.values.includes(entry));
  }
  if (Array.isArray(value)) return value.map((entry) => resolve(entry));
  if (!isPlainObject(value)) return value;
  return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, resolve(entry)]));
};

const mergeInto = (target, source) => {
  Object.entries(source).forEach(([key, value]) => {
    if (isPlainObject(value)) {
      target[key] = mergeInto(isPlainObject(target[key]) ? target[key] : {}, value);
    } else {
      target[key] = resolve(value, target[key]);
    }
  });
  return target;
};

const applyUpdate = (path, changes) => {
  if (!documents.has(path)) throw new Error(`No document to update: ${path}`);
  const next = clone(documents.get(path));
  Object.entries(changes).forEach(([fieldPath, value]) => {
    const keys = fieldPath.split('.');
    const last = keys.pop();
    const parent = keys.reduce((node, key) => {
      if (!isPlainObject(node[key])) node[key] = {};
      return node[key];
    }, next);
    if (value === DELETE_FIELD) delete parent[last];
    else parent[last] = resolve(value, parent[last]);
  });
  documents.set(path, next);
};

const documentSnapshot = (path) => ({
  id: path.split('/').pop(),
  ref: { type: 'document', path, id: path.split('/').pop() },
  exists: () => documents.has(path),
  data: () => clone(documents.get(path)),
  metadata: { fromCache: offline, hasPendingWrites: pendingWrites },
});

const querySnapshot = ({ path, filters = [] }) => {
  const depth = path.split('/').length + 1;
  const docs = [...documents.keys()]
    .filter((key) => key.startsWith(`${path}/`) && key.split('/').length === depth)
    .filter((key) =>
      filters.every(({ field, operator, value }) => {
        if (operator !== '==') throw new Error(`fakeFirestore: unsupported operator ${operator}`);
        return documents.get(key)[field] === value;
      }),
    )
    .map(documentSnapshot);
  return {
    docs,
    size: docs.length,
    empty: docs.length === 0,
    forEach: (fn) => docs.forEach(fn),
    metadata: { fromCache: offline, hasPendingWrites: false },
  };
};

const snapshotOf = (target) =>
  target.type === 'document' ? documentSnapshot(target.path) : querySnapshot(target);

const emit = (path) => {
  const collectionPath = path.split('/').slice(0, -1).join('/');
  [...listeners]
    .filter(({ target }) => target.path === path || target.path === collectionPath)
    .forEach((listener) => listener.onNext(snapshotOf(listener.target)));
};

const throwIfFailing = (operation) => {
  const index = pendingFailures.findIndex((failure) => failure.operation === operation);
  if (index === -1) return;
  const [failure] = pendingFailures.splice(index, 1);
  throw failure.error;
};

export const getFirestore = () => ({ type: 'firestore' });

const joinPath = (parent, segments) =>
  [...(parent.path ? [parent.path] : []), ...segments].join('/');

export const collection = (parent, ...segments) => ({
  type: 'collection',
  path: joinPath(parent, segments),
});

export const doc = (parent, ...segments) => {
  const path = joinPath(parent, segments.length > 0 ? segments : [`doc-${nextId++}`]);
  return { type: 'document', path, id: path.split('/').pop() };
};

export const where = (field, operator, value) => ({ field, operator, value });
export const query = (source, ...filters) => ({
  ...source,
  type: 'query',
  filters: [...(source.filters ?? []), ...filters],
});

export const serverTimestamp = () => SERVER_TIMESTAMP;
export const deleteField = () => DELETE_FIELD;
export const arrayUnion = (...values) => new ArrayUnion(values);
export const arrayRemove = (...values) => new ArrayRemove(values);

export const getDocsFromServer = async (target) => {
  if (offline) throw new Error('unavailable');
  return querySnapshot(target);
};

export const setDoc = async (ref, data, { merge = false } = {}) => {
  throwIfFailing('setDoc');
  const base = merge && documents.has(ref.path) ? clone(documents.get(ref.path)) : {};
  documents.set(ref.path, mergeInto(base, data));
  emit(ref.path);
};

export const addDoc = async (parent, data) => {
  throwIfFailing('addDoc');
  const ref = doc(parent);
  documents.set(ref.path, resolve(data));
  emit(ref.path);
  return ref;
};

export const updateDoc = async (ref, changes) => {
  throwIfFailing('updateDoc');
  applyUpdate(ref.path, changes);
  emit(ref.path);
};

/** Writes arrive at once here; a test can replace this to let one arrive late. */
export const waitForPendingWrites = jest.fn(async () => {});

/** Transactions are serialised, which is the outcome Firestore's conflict retries guarantee. */
let lastTransaction = Promise.resolve();
export const runTransaction = (_db, body) => {
  const run = async () => {
    throwIfFailing('runTransaction');
    const writes = [];
    const result = await body({
      get: async (ref) => {
        throwIfFailing('transaction.get');
        return documentSnapshot(ref.path);
      },
      set: (ref, data) => writes.push({ ref, write: () => documents.set(ref.path, resolve(data)) }),
      update: (ref, changes) => writes.push({ ref, write: () => applyUpdate(ref.path, changes) }),
      delete: (ref) => writes.push({ ref, write: () => documents.delete(ref.path) }),
    });
    writes.forEach(({ write }) => write());
    writes.forEach(({ ref }) => emit(ref.path));
    return result;
  };
  const transaction = lastTransaction.then(run);
  lastTransaction = transaction.catch(() => {});
  return transaction;
};

/** Like the SDK, accepts an options object before the callbacks. */
export const onSnapshot = (target, ...args) => {
  const [onNext, onError] = args.filter((arg) => typeof arg === 'function');
  const includeMetadataChanges = args[0].includeMetadataChanges === true;
  const listener = { target, onNext, onError, includeMetadataChanges };
  listeners.add(listener);
  Promise.resolve().then(() => {
    if (listeners.has(listener)) onNext(snapshotOf(target));
  });
  return () => listeners.delete(listener);
};

/** Test controls. */
export const fakeFirestore = {
  reset() {
    documents.clear();
    listeners.clear();
    pendingFailures.length = 0;
    nextId = 1;
    offline = false;
    pendingWrites = false;
  },
  read: (path) => clone(documents.get(path)),
  list: (path) => querySnapshot({ path }).docs.map((entry) => ({ id: entry.id, ...entry.data() })),
  write(path, data) {
    documents.set(path, resolve(data));
    emit(path);
  },
  update(path, changes) {
    applyUpdate(path, changes);
    emit(path);
  },
  remove(path) {
    documents.delete(path);
    emit(path);
  },
  /** Makes the next call to `operation` (e.g. 'setDoc') reject. */
  failNext(operation, error = new Error('permission-denied')) {
    pendingFailures.push({ operation, error });
  },
  /**
   * Snapshots now come from the cache, as on a phone without a connection. Only the metadata
   * changes, so like the SDK this tells only the listeners that asked for metadata changes.
   */
  setOffline(value) {
    offline = value;
    [...listeners]
      .filter((listener) => listener.includeMetadataChanges)
      .forEach((listener) => listener.onNext(snapshotOf(listener.target)));
  },
  /** Later snapshots contain writes the server has not confirmed, as before the SDK notices an outage. */
  setPendingWrites(value) {
    pendingWrites = value;
  },
  /** Ends every subscription with an error, as Firestore does when access is lost. */
  failListeners(error = new Error('permission-denied')) {
    const failed = [...listeners];
    listeners.clear();
    failed.forEach(({ onError }) => onError?.(error));
  },
  listenerCount: () => listeners.size,
};
