import { apiRequest, jsonBody } from "./http";
import type { BoostTransaction } from "@/types/marketplace";

// Existing API paths. Backend team needs to change POST semantics to return Pending.
export function getBoostTransactions(): Promise<BoostTransaction[]> {
    return apiRequest<BoostTransaction[]>("/transactions");
}

export function submitBoostPayment(listingId: string, paymentReference: string): Promise<BoostTransaction> {
    return apiRequest<BoostTransaction>("/transactions/boost", {
        method: "POST",
        body: jsonBody({
            listingId,
            amount: 5,
            paymentMethod: "QR_CODE",
            paymentReference: paymentReference.trim()
        })
    });
}
