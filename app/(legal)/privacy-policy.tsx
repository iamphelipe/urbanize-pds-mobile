import { LegalDocumentScreen } from "@/src/components/LegalDocumentScreen";
import { privacyPolicyDocument } from "@/src/legal/documents";

export default function PrivacyPolicyScreen() {
  return (
    <LegalDocumentScreen
      icon="privacy-tip"
      intro={privacyPolicyDocument.intro}
      sections={privacyPolicyDocument.sections}
      title={privacyPolicyDocument.title}
      updatedAt={privacyPolicyDocument.updatedAt}
      version={privacyPolicyDocument.version}
    />
  );
}
