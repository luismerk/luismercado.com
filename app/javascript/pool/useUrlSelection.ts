import { useState, useContext } from "react";
import { UNSAFE_LocationContext, UNSAFE_NavigationContext } from "react-router-dom";

export function useUrlSelection(
  key: string,
  fallback = "",
  initial = fallback,
): [string, (value: string, related?: Record<string, string>) => void] {
  const location = useContext(UNSAFE_LocationContext)?.location;
  const navigation = useContext(UNSAFE_NavigationContext)?.navigator;
  const [local, setLocal] = useState(initial);
  if (!location || !navigation) {
    return [local, setLocal];
  }
  return [
    new URLSearchParams(location.search).get(key) ?? fallback,
    (value, related = {}) => {
      const next = new URLSearchParams(location.search);
      for (const [name, selection] of Object.entries({ ...related, [key]: value })) {
        if (selection === (name === key ? fallback : "")) {
          next.delete(name);
        } else {
          next.set(name, selection);
        }
      }
      navigation.push({ pathname: location.pathname, search: next.toString(), hash: location.hash });
    },
  ];
}
