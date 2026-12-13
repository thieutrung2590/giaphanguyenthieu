"use client";

import { prefetchFamilyDataInIdle } from "@/utils/cache/clientFamilyCache";
import { useEffect } from "react";

export default function FamilyDataPrefetcher() {
  useEffect(() => {
    prefetchFamilyDataInIdle();
  }, []);

  return null;
}
