import { notFound } from "next/navigation";
import { DocumentEditor } from "@/components/cms/document-editor";
import { CollectionManager } from "@/components/cms/collection-manager";
import { COLLECTION_KEYS, DOCUMENT_KEYS, type CollectionKey, type DocumentKey } from "@/lib/cms/types";

export default async function WebsiteModulePage({ params }: { params: Promise<{ module: string }> }) {
  const { module } = await params;
  if (module === "trust") {
    return (
      <DocumentEditor
        docKey="homepage"
        part={{ field: "trust", title: "Trust indicators", description: "The short facts under the homepage banner, such as \"Live online classes\". Add, reorder, hide or link them." }}
      />
    );
  }
  if (DOCUMENT_KEYS.includes(module as DocumentKey)) return <DocumentEditor docKey={module as DocumentKey} />;
  if (COLLECTION_KEYS.includes(module as CollectionKey)) return <CollectionManager table={module as CollectionKey} />;
  notFound();
}
