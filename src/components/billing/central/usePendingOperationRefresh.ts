"use client";
import { useEffect, useRef, useState } from "react";
import type { CapabilityResponse } from "@/lib/api/subscription-central";

export const OPERATION_CHECK_INTERVAL = 5000;

export default function usePendingOperationRefresh(options: {
  scope: string | null;
  pending: boolean;
  loading: boolean;
  ready: boolean;
  revalidate: (signal: AbortSignal) => Promise<CapabilityResponse | undefined>;
  completed: () => Promise<void>;
}) {
  const latest = useRef(options);
  latest.current = options;
  const identity = useRef({ scope: options.scope, epoch: 0 });
  if (identity.current.scope !== options.scope)
    identity.current = { scope: options.scope, epoch: identity.current.epoch + 1 };
  const epoch = identity.current.epoch;
  const controls = useRef<{
    check: () => void;
    schedule: () => void;
    stopTimer: () => void;
    finish: () => boolean;
  } | null>(null);
  const [state, setState] = useState({
    scope: epoch,
    pending: false,
    checking: false,
    failed: false,
  });

  useEffect(() => {
    if (!options.scope) return;
    const scope = epoch;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let checking = false;
    let waiting = latest.current.pending;
    let refreshed = false;
    const current = () => !controller.signal.aborted && identity.current.epoch === scope;
    const stopTimer = () => {
      clearTimeout(timer);
      timer = undefined;
    };
    const finish = () => {
      if (!current() || !refreshed || latest.current.pending || !latest.current.ready) return false;
      waiting = false;
      stopTimer();
      setState({ scope, pending: false, checking: false, failed: false });
      return true;
    };
    const schedule = () => {
      if (current() && (waiting || latest.current.pending) && !checking && !timer)
        timer = setTimeout(() => {
          timer = undefined;
          void check();
        }, OPERATION_CHECK_INTERVAL);
    };
    async function check() {
      if (finish()) return;
      if (!current() || checking || latest.current.loading) {
        schedule();
        return;
      }
      stopTimer();
      checking = true;
      waiting = true;
      setState({ scope, pending: true, checking: true, failed: false });
      try {
        const data = await latest.current.revalidate(controller.signal);
        if (!current()) return;
        if (!data) throw new Error("Conferência indisponível");
        if (typeof data.capabilities.operationPending !== "boolean")
          throw new Error("Conferência não confirmada");
        if (data.capabilities.operationPending === false) {
          // Atualiza preço, assinatura e recorrência antes de permitir outra ação.
          await latest.current.completed();
          if (current()) {
            refreshed = true;
            if (!finish()) setState({ scope, pending: true, checking: false, failed: false });
          }
          return;
        }
        refreshed = false;
        setState({ scope, pending: true, checking: false, failed: false });
      } catch {
        if (current()) setState({ scope, pending: true, checking: false, failed: true });
      } finally {
        checking = false;
        if (current()) schedule();
      }
    }
    controls.current = { check: () => void check(), schedule, stopTimer, finish };
    setState({ scope, pending: latest.current.pending, checking: false, failed: false });
    schedule();
    return () => {
      controller.abort();
      stopTimer();
      controls.current = null;
    };
  }, [options.scope, epoch]);
  useEffect(() => {
    if (!options.pending && controls.current?.finish()) return;
    if (options.pending) controls.current?.schedule();
    else if (!state.pending && !state.checking) controls.current?.stopTimer();
  }, [options.pending, options.scope, options.ready, state.pending, state.checking]);

  return {
    pending: options.pending || (state.scope === epoch && state.pending),
    checking: options.loading || (state.scope === epoch && state.checking),
    failed: state.scope === epoch && state.failed,
    verify: () => controls.current?.check(),
  };
}
