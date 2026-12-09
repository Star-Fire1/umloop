import { redirect } from "next/navigation";

// Both entry URLs use the same UM email sign-in flow.
export default function Page() {
    redirect("/");
}
