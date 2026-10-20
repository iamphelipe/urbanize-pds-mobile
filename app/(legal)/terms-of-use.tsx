import { LegalDocumentScreen } from "@/src/components/LegalDocumentScreen";
import { termsOfUseDocument } from "@/src/legal/documents";

export default function TermsOfUseScreen() {
  return (
    <LegalDocumentScreen
      icon="gavel"
      intro={termsOfUseDocument.intro}
      sections={termsOfUseDocument.sections}
      title={termsOfUseDocument.title}
      updatedAt={termsOfUseDocument.updatedAt}
      version={termsOfUseDocument.version}
    />
  );
}
