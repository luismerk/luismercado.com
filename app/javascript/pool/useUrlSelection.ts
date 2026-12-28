import { useState, useRef } from "react";
import { useInRouterContext, UNSAFE_LocationContext, UNSAFE_NavigationContext } from "react-router-dom";
import { useContext } from "react";

export function useUrlSelection(key: string, fallback = "", initial = fallback): [string, (value: string) => void] {
  const inRouter = useInRouterContext();
  const location = useContext(UNSAFE_LocationContext)?.location;
  const navigation = useContext(UNSAFE_NavigationContext)?.navigator;
  const [local, setLocal] = useState(initial);
  const latest = useRef(location?.search ?? "");
  latest.current = location?.search ?? "";
  if (!inRouter || !location || !navigation) return [local, setLocal];
  return [new URLSearchParams(location.search).get(key) ?? fallback, value => {
    const next = new URLSearchParams(latest.current);
    if (value === fallback) next.delete(key);
    else next.set(key, value);
    const search = next.toString();
    latest.current = search;
    navigation.push({ pathname: location.pathname, search, hash: location.hash });
  }];
}
