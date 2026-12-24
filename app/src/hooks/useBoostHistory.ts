"use client";

import { useCallback, useEffect, useState } from "react";
import { useApi } from "@/lib/api/http";
import { getBoostTransactions } from "@/lib/api/boost";
import { useMarket } from "@/lib/store";
import type { BoostTransaction } from "@/types/marketplace";

// Read-only on load. Submission lives in BoostControl and uses the API client.
export function useBoostHistory() {
    const { profile } = useMarket();
    const [transactions, setTransactions] = useState<BoostTransaction[]>([]);
    const [loading, setLoading] = useState(useApi);
    const [error, setError] = useState(false);

    const refresh = useCallback(async () => {
        if (!useApi || !profile.loggedIn) {
            setTransactions([]);
            setLoading(false);
            setError(false);
            return;
        }
        setLoading(true);
        setError(false);
        try {
            setTransactions(await getBoostTransactions());
        } catch {
            setError(true); // Fail closed: do not allow boosting if history is unavailable.
        } finally {
            setLoading(false);
        }
    }, [profile.loggedIn, profile.email]);

    useEffect(() => { void refresh(); }, [refresh]);

    const addTransaction = useCallback((transaction: BoostTransaction) => {
        setTransactions(previous => [transaction, ...previous.filter(row => row.id !== transaction.id)]);
    }, []);

    return { transactions, loading, error, addTransaction, refresh };
}
