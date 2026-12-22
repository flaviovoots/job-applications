import { useRouter } from "expo-router";

import { ApplicationForm } from "../components/ApplicationForm";
import { type FormValues, newApplication } from "../store/edits";

const EMPTY: FormValues = {
  company: "",
  role: "",
  status: "saved",
  appliedDate: "",
  jobUrl: "",
  location: "",
  salaryRange: "",
  workMode: "",
  nextStep: "",
  jobDescription: "",
  coverLetter: "",
};

/** The form for a new application, which then shows in the list. */
export default function New() {
  const router = useRouter();

  return (
    <ApplicationForm
      initial={EMPTY}
      toEdit={newApplication}
      onSaved={() => router.dismissTo("/")}
    />
  );
}
