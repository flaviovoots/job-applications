import type { ReactNode } from "react";
import type { ApplicationDetail, TrashedDetail } from "../../../shared/api.js";
import { WORK_MODE_LABELS } from "../../../shared/fields.js";
import { displayDay } from "../../../shared/dates.js";
import StatusBadge from "./StatusBadge";

// One term and its definition; an empty value shows "Not set".
function Field({
  term,
  value,
  className = "",
}: {
  term: string;
  value: ReactNode;
  className?: string;
}) {
  return (
    <>
      <dt className="font-medium">{term}</dt>
      <dd className={`mb-2 wrap-anywhere sm:mb-0 ${className}`}>
        {value ?? <span className="text-gray-600">Not set</span>}
      </dd>
    </>
  );
}

// An application's fields, on the detail page and the trash detail page.
export default function ApplicationFields({
  application,
}: {
  application: ApplicationDetail | TrashedDetail;
}) {
  const { appliedDate, jobUrl, workMode } = application;

  return (
    // One column on a phone, terms beside definitions from sm up.
    <dl className="grid gap-x-4 sm:grid-cols-[max-content_1fr] sm:gap-y-2">
      <Field
        term="Status"
        value={<StatusBadge status={application.status} />}
      />
      <Field
        term="Applied date"
        value={appliedDate && displayDay(appliedDate)}
      />
      <Field
        term="Job URL"
        value={
          jobUrl && (
            <a
              href={jobUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              {jobUrl}
            </a>
          )
        }
      />
      <Field term="Location" value={application.location} />
      <Field term="Salary range" value={application.salaryRange} />
      <Field term="Work mode" value={workMode && WORK_MODE_LABELS[workMode]} />
      <Field term="Next step" value={application.nextStep} />
      <Field
        term="Job description"
        value={application.jobDescription}
        className="whitespace-pre-wrap"
      />
      <Field
        term="Cover letter"
        value={application.coverLetter}
        className="whitespace-pre-wrap"
      />
    </dl>
  );
}
