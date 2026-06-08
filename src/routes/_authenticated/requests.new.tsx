import { createFileRoute } from "@tanstack/react-router";
import { RequestForm } from "@/components/RequestForm";

export const Route = createFileRoute("/_authenticated/requests/new")({
  head: () => ({ meta: [{ title: "New Request | Pleng Limited" }] }),
  component: NewRequest,
});

function NewRequest() {
  return <RequestForm mode="create" />;
}
