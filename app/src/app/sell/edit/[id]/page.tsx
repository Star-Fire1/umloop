import { ListingEditor } from "@/components/listings/ListingEditor";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    return <ListingEditor editId={id} />;
}
