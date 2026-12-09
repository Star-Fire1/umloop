import "server-only";

import { applicationDefault, cert, getApps, initializeApp, type ServiceAccount } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";

// Use the same Admin app for both API routes.
function initializeFirebase() {
    const existing = getApps()[0];
    if (existing) return existing;

    const credentials = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    const parsedJson = credentials ? JSON.parse(credentials) : null;

    const projectId = process.env.FIREBASE_PROJECT_ID || parsedJson?.project_id;
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL || parsedJson?.client_email;
    const rawPrivateKey = process.env.FIREBASE_PRIVATE_KEY || parsedJson?.private_key;
    const privateKey = rawPrivateKey
        ?.replace(/^["']|["']$/g, "")
        .replace(/\\n/g, "\n");

    const serviceAccount: ServiceAccount | null =
        projectId && clientEmail && privateKey
            ? { projectId, clientEmail, privateKey }
            : parsedJson;

    const storageBucket = process.env.FIREBASE_STORAGE_BUCKET || process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;

    return initializeApp({
        credential: serviceAccount ? cert(serviceAccount) : applicationDefault(),
        ...(projectId ? { projectId } : {}),
        ...(storageBucket ? { storageBucket } : {})
    });
}

const app = initializeFirebase();

export const adminAuth = getAuth(app);
export const adminDb = getFirestore(app);
export const adminStorage = getStorage(app);
