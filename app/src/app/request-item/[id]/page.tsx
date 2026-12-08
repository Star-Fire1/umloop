import { RequestForm } from "@/components/requests/RequestForm";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    return <RequestForm id={id} donation={false} />;
}
