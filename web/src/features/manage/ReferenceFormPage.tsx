import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router";
import type { ApiError } from "#src/api/api-error";
import { NotFoundPage } from "#src/app/NotFoundPage";
import { fetchReference, referencesKeys, type ReferenceDetail } from "#src/features/catalogue/references-api";
import { ReferenceForm } from "./ReferenceForm";
import { EMPTY_FORM_VALUES, valuesFromReference } from "./reference-form-values";
import { useAddReference, useEditReference } from "./reference-mutations";

function AddReferenceForm() {
  const addReference = useAddReference();
  return (
    <ReferenceForm
      heading="Add reference"
      initialValues={EMPTY_FORM_VALUES}
      isbnLocked={false}
      committed={null}
      submit={(values, body) => addReference.mutateAsync({ isbn: values.isbn, ...body })}
    />
  );
}

function EditReferenceForm({ reference }: { reference: ReferenceDetail }) {
  const editReference = useEditReference(reference.id);
  return (
    <ReferenceForm
      heading="Edit reference"
      initialValues={valuesFromReference(reference)}
      isbnLocked
      committed={reference.committed}
      submit={(_values, body) => editReference.mutateAsync(body)}
    />
  );
}

function LoadedEditForm({ id }: { id: string }) {
  const reference = useQuery<ReferenceDetail, ApiError>({
    queryKey: referencesKeys.detail(id),
    queryFn: ({ signal }) => fetchReference(id, signal),
  });
  if (reference.isPending) {
    return <p className="text-gray-500">Loading</p>;
  }
  if (reference.isError) {
    return reference.error.code === "NOT_FOUND" ? (
      <NotFoundPage />
    ) : (
      <p role="alert" className="text-red-700">
        {reference.error.message}
      </p>
    );
  }
  return <EditReferenceForm reference={reference.data} />;
}

export function ReferenceFormPage() {
  const { id } = useParams();
  return id === undefined ? <AddReferenceForm /> : <LoadedEditForm id={id} />;
}
