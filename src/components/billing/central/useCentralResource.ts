"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { BillingApiError } from "@/lib/api/billing";

export default function useCentralResource<T>(
  key: string | null,
  load: (signal: AbortSignal) => Promise<T>,
  revision = 0
) {
  const loader = useRef(load);
  loader.current = load;
  const identity = useRef(key);
  const sequence = useRef(0);
  const retryAt = useRef(0);
  const active = useRef<{
    controller: AbortController;
    promise: Promise<T | undefined>;
  } | null>(null);
  if (identity.current !== key) {
    identity.current = key;
    retryAt.current = 0;
    sequence.current += 1;
  }
  const [retry, setRetry] = useState(0);
  const [stored, setStored] = useState<{
    key: string | null;
    data: T | null;
    loading: boolean;
    error: string | null;
    status: number | null;
  }>({ key, data: null, loading: Boolean(key), error: null, status: null });
  const state =
    stored.key === key
      ? stored
      : { key, data: null, loading: Boolean(key), error: null, status: null };
  const revalidate = useCallback(
    (signal?: AbortSignal): Promise<T | undefined> => {
      if (!key || signal?.aborted || Date.now() < retryAt.current)
        return Promise.resolve(undefined);
      if (active.current && !active.current.controller.signal.aborted)
        return active.current.promise;
      const request = ++sequence.current;
      const controller = new AbortController();
      const abort = () => controller.abort();
      signal?.addEventListener("abort", abort, { once: true });
      setStored((old) => ({
        key,
        data: old.key === key ? old.data : null,
        loading: true,
        error: null,
        status: null,
      }));
      const promise = loader
        .current(controller.signal)
        .then((data) => {
          if (
            identity.current === key &&
            sequence.current === request &&
            !controller.signal.aborted
          ) {
            setStored({ key, data, loading: false, error: null, status: null });
            return data;
          }
          return undefined;
        })
        .catch((error) => {
          if (identity.current !== key || sequence.current !== request || controller.signal.aborted)
            return undefined;
          if (error instanceof BillingApiError && error.retryAt !== null)
            retryAt.current = error.retryAt;
          setStored((old) => ({
            ...old,
            key,
            data:
              error instanceof BillingApiError && [401, 403].includes(error.status)
                ? null
                : old.data,
            loading: false,
            status: error instanceof BillingApiError ? error.status : null,
            error:
              error instanceof BillingApiError && error.status === 403
                ? "Seu acesso permite apenas o resumo da assinatura."
                : error instanceof BillingApiError && error.status === 429
                  ? error.message
                  : "Não foi possível carregar estas informações. Tente novamente.",
          }));
          return undefined;
        })
        .finally(() => {
          signal?.removeEventListener("abort", abort);
          if (active.current?.controller === controller) active.current = null;
          if (identity.current === key && sequence.current === request && controller.signal.aborted)
            setStored((old) => ({ ...old, loading: false }));
        });
      active.current = { controller, promise };
      return promise;
    },
    [key]
  );
  useEffect(() => {
    if (!key) {
      setStored({ key, data: null, loading: false, error: null, status: null });
      return;
    }
    void revalidate();
    return () => {
      active.current?.controller.abort();
      sequence.current += 1;
    };
  }, [key, revision, retry, revalidate]);
  return {
    ...state,
    revalidate,
    retry: () => {
      if (
        Date.now() >= retryAt.current &&
        (!active.current || active.current.controller.signal.aborted)
      )
        setRetry((n) => n + 1);
    },
  };
}
