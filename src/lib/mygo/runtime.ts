/**
 * Minimal typed client for the MyGo runtime (the `window.mygo` object MyGo
 * injects into every page). This mirrors the public surface of the
 * `mygo-runtime` npm package so the generated bindings can import it locally
 * without an extra dependency. Keep it in sync with `mygo-runtime` when the
 * generated client changes.
 */

export interface CallOptions {
  /** Cancels the call: it aborts the Go method's context, as `fetch` does. */
  signal?: AbortSignal;
}

export interface GoEvent<T> {
  readonly name: string;
  on(listener: (payload: T) => void): () => void;
  once(listener: (payload: T) => void): () => void;
}

export interface Cancellable<A extends unknown[], R> {
  (...args: A): Promise<R>;
  with(options: CallOptions): (...args: A) => Promise<R>;
}

interface MyGoWindowRuntime {
  call<T>(method: string, ...args: unknown[]): Promise<T>;
  callWith<T>(method: string, args: unknown[], options?: CallOptions): Promise<T>;
  on<T>(name: string, listener: (payload: T) => void): () => void;
  once<T>(name: string, listener: (payload: T) => void): () => void;
  channel<T>(onmessage?: (value: T) => void): unknown;
  readonly platform: string;
  readonly windowId: number;
  readonly version: string;
  readonly locale: string;
  readonly dir: "ltr" | "rtl";
  readonly windowActive: boolean;
}

declare global {
  interface Window {
    mygo?: MyGoWindowRuntime;
  }
}

/** Reports whether the page runs inside a MyGo window. */
export function isMyGo(): boolean {
  return typeof globalThis === "object" && (globalThis as { mygo?: unknown }).mygo !== undefined;
}

/** Returns the MyGo runtime; throws outside a MyGo window. */
export function runtime(): MyGoWindowRuntime {
  const rt = (globalThis as { mygo?: MyGoWindowRuntime }).mygo;
  if (!rt) throw new Error("mygo: runtime not found; is this page running inside a MyGo window?");
  return rt;
}

/** Calls a bound Go method by name. */
export function call<T = unknown>(method: string, ...args: unknown[]): Promise<T> {
  try {
    return runtime().call<T>(method, ...args);
  } catch (err) {
    return Promise.reject(err);
  }
}

/** Calls a bound Go method by name with call options (e.g. a cancel signal). */
export function callWith<T = unknown>(method: string, args: unknown[], options?: CallOptions): Promise<T> {
  try {
    return runtime().callWith<T>(method, args, options);
  } catch (err) {
    return Promise.reject(err);
  }
}

/** Binds a Go method by name, as the generated client does. */
export function bind<A extends unknown[], R>(method: string, args: (...a: A) => unknown[]): Cancellable<A, R> {
  const bound = ((...a: A) => callWith<R>(method, args(...a))) as Cancellable<A, R>;
  bound.with = (options: CallOptions) => (...a: A) => callWith<R>(method, args(...a), options);
  return bound;
}

/** Subscribes to a Go event by name; returns an unsubscribe function. */
export function on<T = unknown>(name: string, listener: (payload: T) => void): () => void {
  return runtime().on<T>(name, listener);
}

/** Like {@link on}, but unsubscribes after the first event. */
export function once<T = unknown>(name: string, listener: (payload: T) => void): () => void {
  return runtime().once<T>(name, listener);
}

/** Declares a typed Go event, as the generated client does. */
export function event<T>(name: string): GoEvent<T> {
  return {
    name,
    on: (listener) => on<T>(name, listener),
    once: (listener) => once<T>(name, listener),
  };
}
