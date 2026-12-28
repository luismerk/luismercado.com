import { useSearchParams } from "react-router-dom";

export function useUrlSelection(key: string, fallback = ""): [string, (value: string) => void] {
  const [params, setParams] = useSearchParams();
  return [params.get(key) ?? fallback, value => setParams(previous => {
    const next = new URLSearchParams(previous);
    if (value === fallback) next.delete(key);
    else next.set(key, value);
    return next;
  })];
}
