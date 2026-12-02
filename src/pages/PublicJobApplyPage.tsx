import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { applyForJob } from "../api/career";
import axios from "axios";
import { getPublicJobById } from "../api/jobs";
import type { Job } from "../types/job";

type CandidateDetails = Partial<
  Record<"firstName" | "lastName" | "email" | "phone", string>
>;

type WorkEntry = {
  id: string;
  company: string;
  jobTitle: string;
  startDate: string;
  endDate: string;
};

type EducationEntry = {
  id: string;
  qualification: string;
  institution: string;
  startYear: string;
  endYear: string;
};

function extractEducation(text: string): EducationEntry[] {
  const lines = text.split(/\r?\n/).map((line) => line.trim());
  const headingIndex = lines.findIndex((line) =>
    /^(?:education|academic qualifications)\s*:?$/i.test(line),
  );

  if (headingIndex === -1) return [];

  const entries: EducationEntry[] = [];
  const entryPattern =
    /^(.+?)\s+[–—-]\s+(.+?)\s+(\d{4})\s*[–—-]\s*(\d{4}|present|ongoing)$/i;

  for (const line of lines.slice(headingIndex + 1)) {
    if (
      /^(?:skills|core skills|projects|key projects|certifications|professional experience)\s*:?$/i.test(
        line,
      )
    ) {
      break;
    }

    const match = line.match(entryPattern);
    if (!match) continue;

    const [, qualification, institution, startYear, endYear] = match;

    entries.push({
      id: crypto.randomUUID(),
      qualification: qualification.trim(),
      institution: institution.trim(),
      startYear,
      endYear,
    });
  }

  return entries;
}

function extractWorkExperience(text: string): WorkEntry[] {
  const entries: WorkEntry[] = [];
  let inExperienceSection = false;

  const rolePattern =
    /^(.+?)\s+[-–—]\s+(.+?)\s+(\d{4})\s*[-–—]\s*(\d{4}|present|current)$/i;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    if (
      /^(?:professional experience|work experience|employment history|experience):?$/i.test(
        line,
      )
    ) {
      inExperienceSection = true;
      continue;
    }

    if (!inExperienceSection) continue;
    if (
      /^(?:key projects|projects|education|certifications|skills):?$/i.test(
        line,
      )
    )
      break;

    const match = line.match(rolePattern);
    if (!match) continue;

    const [, company, jobTitle, startDate, endDate] = match;

    entries.push({
      id: crypto.randomUUID(),
      company: company.trim(),
      jobTitle: jobTitle.trim(),
      startDate,
      endDate,
    });
  }

  return entries;
}

function extractContactDetails(text: string): CandidateDetails {
  const fields: CandidateDetails = {};
  const header = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 18);
  const email = text.match(/[\w.%+-]+@[\w.-]+\.[a-z]{2,}/i)?.[0];
  if (email) fields.email = email;

  for (const line of header) {
    const phone = line
      .match(/(?:\+?\d[\d(). -]{6,}\d|\(\d{3}\)[ .-]*\d{3}[ .-]*\d{4})/g)
      ?.find((value) => /^\d{10,15}$/.test(value.replace(/\D/g, "")));
    if (phone) {
      fields.phone = phone.trim();
      break;
    }
  }

  const nameLine = header
    .slice(0, 4)
    .map((line) =>
      line
        .split(/[|•]/)[0]
        .replace(/^(?:full name|name)\s*:\s*/i, "")
        .trim(),
    )
    .find(
      (line) =>
        /^[\p{L}][\p{L}'’.-]*(?:\s+[\p{L}][\p{L}'’.-]*){1,4}$/u.test(line) &&
        !/\b(resume|résumé|curriculum|vitae|developer|engineer|designer|manager|analyst|senior|junior|experience|education|contact|summary|profile|skills)\b/i.test(
          line,
        ),
    );
  if (nameLine) {
    const [firstName, ...rest] = nameLine.split(/\s+/);
    fields.firstName = firstName;
    fields.lastName = rest.join(" ");
  }
  return fields;
}

async function readResumeText(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  if (/\.docx$/i.test(file.name)) {
    const mammoth = await import("mammoth");
    return (await mammoth.extractRawText({ arrayBuffer: buffer })).value;
  }

  const [pdfjs, worker] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const loadingTask = pdfjs.getDocument({ data: buffer });

  try {
    const pdf = await loadingTask.promise;
    const pages: string[] = [];

    for (let index = 1; index <= Math.min(2, pdf.numPages); index++) {
      const page = await pdf.getPage(index);
      const content = await page.getTextContent();

      const text = content.items
        .map((item) => {
          if ("str" in item) {
            return item.str + (item.hasEOL ? "\n" : " ");
          }
          return "";
        })
        .join("");

      pages.push(text);
    }

    return pages.join("\n");
  } finally {
    await loadingTask.destroy();
  }
}

function extractSkills(text: string): string[] {
  const skills: string[] = [];
  const seen = new Set<string>();
  let inSkillsSection = false;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    if (/^(?:core skills|technical skills|skills)\s*:?$/i.test(line)) {
      inSkillsSection = true;
      continue;
    }

    if (!inSkillsSection) continue;

    if (
      /^(?:(?:professional|work) experience|experience|education|(?:key )?projects|certifications)\s*:?$/i.test(
        line,
      )
    ) {
      break;
    }

    const values = line.replace(/^[^:,]+:\s*/, "");

    for (const item of values.split(/[,;•]/)) {
      const skill = item.trim();
      const key = skill.toLowerCase();

      if (skill && !seen.has(key)) {
        seen.add(key);
        skills.push(skill);
      }
    }
  }

  return skills;
}

function createWorkEntry(): WorkEntry {
  return {
    id: crypto.randomUUID(),
    company: "",
    jobTitle: "",
    startDate: "",
    endDate: "",
  };
}

function createEducationEntry(): EducationEntry {
  return {
    id: crypto.randomUUID(),
    qualification: "",
    institution: "",
    startYear: "",
    endYear: "",
  };
}

const MAX_RESUME_BYTES = 1_000_000; // 1 MB

function PublicJobApplyPage() {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
  });

  const [experienceYears, setExperienceYears] = useState("");
  const [skillsText, setSkillsText] = useState("");
  const [workExperience, setWorkExperience] = useState<WorkEntry[]>(() => [
    createWorkEntry(),
  ]);
  const [education, setEducation] = useState<EducationEntry[]>(() => [
    createEducationEntry(),
  ]);
  

  const [profileLinks, setProfileLinks] = useState({
    portfolioUrl: "",
    linkedinUrl: "",
    githubUrl: "",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const easyPicker = useRef<HTMLInputElement>(null);
  const selection = useRef(0);
  const [reading, setReading] = useState(false);
  const [attachment, setAttachment] = useState<File | null>(null);
  const [notice, setNotice] = useState("");

  const [job, setJob] = useState<Job | null>(null);
  const [jobError, setJobError] = useState("");

  const questions = job?.applicationQuestions ?? [];

  useEffect(
    () => () => {
      selection.current += 1;
    },
    [],
  );

  useEffect(() => {
    let active = true;

    setJob(null);
    setJobError("");

    if (!jobId) {
      setJobError("Invalid job link.");
      return;
    }

    async function loadJob(id: string) {
      try {
        const result = await getPublicJobById(id);
        if (!active) return;

        if (result.success) {
          setJob(result.data);
        } else {
          setJobError("Unable to load this job.");
        }
      } catch {
        if (active) setJobError("Unable to load this job.");
      }
    }

    void loadJob(jobId);

    return () => {
      active = false;
    };
  }, [jobId]);

  const chooseResume = async (
    event: React.ChangeEvent<HTMLInputElement>,
    autofill: boolean,
  ) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    const current = ++selection.current;
    setReading(false);
    if (!/\.(pdf|docx)$/i.test(file.name)) {
      setNotice("Please choose a PDF or DOCX file.");
      return;
    }
    if (file.size > MAX_RESUME_BYTES) {
      setNotice("This résumé exceeds 1 MB. Please choose a smaller file.");
      return;
    }
    setAttachment(file);
    if (!autofill) {
      setNotice("File selected. Fill in your details below.");
      return;
    }
    setReading(true);
    setNotice("Reading your résumé…");
    try {
      const text = await readResumeText(file);
      if (current !== selection.current) return;

      const fields = extractContactDetails(text);
      const years = text.match(
        /\b(\d+(?:\.\d+)?)\s*\+?\s*years?\s+(?:of\s+)?(?:professional\s+|relevant\s+)?experience\b/i,
      )?.[1];

      if (years) {
        setExperienceYears((previous) => previous || years);
      }
      const skills = extractSkills(text);

      if (skills.length > 0) {
        setSkillsText((previous) =>
          previous.trim() ? previous : skills.join(", "),
        );
      }

      const parsedEducation = extractEducation(text);

      if (parsedEducation.length > 0) {
        setEducation((previous) => {
          const hasDetails = previous.some((row) =>
            [
              row.qualification,
              row.institution,
              row.startYear,
              row.endYear,
            ].some((value) => value.trim() !== ""),
          );

          return hasDetails ? previous : parsedEducation;
        });
      }

      const parsedExperience = extractWorkExperience(text);

      if (parsedExperience.length > 0) {
        setWorkExperience((previous) => {
          const hasDetails = previous.some((row) =>
            [row.company, row.jobTitle, row.startDate, row.endDate].some(
              (value) => value.trim() !== "",
            ),
          );

          return hasDetails ? previous : parsedExperience;
        });
      }

      setFormData((previous) => ({
        ...previous,
        firstName: previous.firstName || fields.firstName || "",
        lastName: previous.lastName || fields.lastName || "",
        email: previous.email || fields.email || "",
        phone: previous.phone || fields.phone || "",
      }));
      setNotice(
        Object.keys(fields).length
          ? "Review the suggested details and complete any empty fields."
          : "No contact details found. Please enter them manually.",
      );
    } catch {
      if (current === selection.current)
        setNotice(
          "Couldn’t read this résumé. Please enter your details manually.",
        );
    } finally {
      if (current === selection.current) setReading(false);
    }
  };

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = event.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const inputs = new FormData(event.currentTarget);

    const applicationAnswers = questions.map((question) => {
      const name = `question-${question.id}`;

      return {
        questionId: question.id,
        answer:
          question.type === "checkbox"
            ? inputs.getAll(name).map(String)
            : String(inputs.get(name) ?? "").trim(),
      };
    });

    if (reading || loading) return;

    if (!jobId) {
      setError("Invalid job link.");
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const result = await applyForJob(
        jobId,
        {
          firstName: formData.firstName.trim(),
          lastName: formData.lastName.trim(),
          email: formData.email.trim(),
          phone: formData.phone.trim() || undefined,
          applicationAnswers,
          portfolioUrl: profileLinks.portfolioUrl.trim() || undefined,
          linkedinUrl: profileLinks.linkedinUrl.trim() || undefined,
          githubUrl: profileLinks.githubUrl.trim() || undefined,

          experienceYears:
            experienceYears.trim() === "" ? undefined : Number(experienceYears),

          skills: skillsText
            .split(",")
            .map((skill) => skill.trim())
            .filter(Boolean),

          workExperience: workExperience
            .filter((row) =>
              [row.company, row.jobTitle, row.startDate, row.endDate].some(
                (value) => value.trim() !== "",
              ),
            )
            .map((row) => ({
              company: row.company.trim(),
              jobTitle: row.jobTitle.trim(),
              startDate: row.startDate.trim() || undefined,
              endDate: row.endDate.trim() || undefined,
            })),

          education: education
            .filter((row) =>
              [
                row.qualification,
                row.institution,
                row.startYear,
                row.endYear,
              ].some((value) => value.trim() !== ""),
            )
            .map((row) => ({
              qualification: row.qualification.trim(),
              institution: row.institution.trim(),
              startYear: row.startYear.trim() || undefined,
              endYear: row.endYear.trim() || undefined,
            })),
        },
        attachment,
      );

      if (result.success) {
        setSuccess(true);
      }
    } catch (error) {
      if (
        axios.isAxiosError<{ code?: string; message?: string }>(error) &&
        error.response?.status === 409 &&
        error.response.data?.code === "ALREADY_APPLIED"
      ) {
        setError(
          error.response.data.message ?? "You’ve already applied for this job.",
        );
      } else {
        setError("Unable to submit your application. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  if (jobError) {
    return (
      <p role="alert" className="p-6 text-red-600">
        {jobError}
      </p>
    );
  }

  if (!job) {
    return <p className="p-6 text-slate-600">Loading application…</p>;
  }

  if (success) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50/70 px-4 py-8">
        <div className="w-full max-w-lg rounded-2xl border border-slate-200/80 bg-white p-6 text-center shadow-xs sm:p-10">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 ring-8 ring-emerald-50/50">
            <svg
              className="h-7 w-7"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth="2"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
          </div>

          <h1 className="mt-5 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Application Submitted!
          </h1>

          <p className="mt-2.5 text-xs leading-relaxed text-slate-500 sm:text-sm">
            Thank you for taking the time to apply. We've received your details
            and our recruitment team will review your application shortly.
          </p>

          <button
            type="button"
            onClick={() => navigate(`/careers/jobs/${jobId}`)}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-xs font-semibold text-white shadow-xs transition-all duration-200 hover:bg-slate-800 active:scale-[0.98] sm:text-sm"
          >
            <svg
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth="2"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18"
              />
            </svg>
            Back to Job Details
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50/70 pb-12 text-slate-800">
      <header className="border-b border-slate-200/80 bg-white">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={() => navigate(`/careers/jobs/${jobId}`)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
          >
            <svg
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth="2"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18"
              />
            </svg>
            Back
          </button>
          <span className="text-xs font-semibold uppercase tracking-wider text-[#009689]">
            Job Application
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 pt-4 sm:px-6 sm:pt-8">
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
          <div className="border-b border-slate-100 bg-white p-5 sm:p-8">
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Apply for this position
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              Fields marked with{" "}
              <span className="text-[#009689] font-semibold">*</span> are
              required.
            </p>
          </div>

          <div className="p-5 sm:p-8">
            {error && (
              <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50/80 p-3.5 text-xs text-rose-800">
                <svg
                  className="h-4 w-4 shrink-0 text-rose-600"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth="2"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z"
                  />
                </svg>
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              <input
                ref={easyPicker}
                type="file"
                accept=".pdf,.docx"
                hidden
                onChange={(event) => void chooseResume(event, true)}
              />

              <button
                type="button"
                disabled={reading || loading}
                onClick={() => easyPicker.current?.click()}
                className="rounded-xl bg-[#009689] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                {reading ? "Reading résumé…" : "Easy Apply with résumé"}
              </button>

              <p className="text-xs text-slate-500">
                Choose a PDF or DOCX résumé, up to 1 MB, to autofill your
                details.
              </p>

              <fieldset disabled={loading} className="space-y-2">
                <legend className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Résumé file
                </legend>

                <label className="block cursor-pointer rounded-xl border border-dashed border-slate-300 bg-slate-50/50 p-4 focus-within:ring-2 focus-within:ring-[#009689]">
                  <span className="block text-sm font-semibold text-slate-800">
                    {attachment
                      ? "Choose a different résumé"
                      : "Choose a résumé"}
                  </span>
                  <span className="text-xs text-slate-500">
                    PDF or DOCX · Maximum 1 MB
                  </span>

                  <input
                    type="file"
                    accept=".pdf,.docx"
                    className="sr-only"
                    onChange={(event) => void chooseResume(event, false)}
                  />
                </label>

                {attachment && (
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="break-all text-slate-700">
                      Selected: {attachment.name}
                    </span>

                    <button
                      type="button"
                      className="shrink-0 text-slate-600 underline"
                      onClick={() => {
                        selection.current += 1;
                        setAttachment(null);
                        setReading(false);
                        setNotice("");
                      }}
                    >
                      Remove
                    </button>
                  </div>
                )}
              </fieldset>

              <p role="status" className="empty:hidden text-sm text-slate-600">
                {notice}
              </p>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                    First Name <span className="text-[#009689]">*</span>
                  </label>
                  <input
                    type="text"
                    name="firstName"
                    value={formData.firstName}
                    onChange={handleChange}
                    required
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-3 text-sm text-slate-900 transition-all placeholder:text-slate-400 focus:border-[#009689] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#009689]/10"
                    placeholder="Jane"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                    Last Name <span className="text-[#009689]">*</span>
                  </label>
                  <input
                    type="text"
                    name="lastName"
                    value={formData.lastName}
                    onChange={handleChange}
                    required
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-3 text-sm text-slate-900 transition-all placeholder:text-slate-400 focus:border-[#009689] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#009689]/10"
                    placeholder="Doe"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Email Address <span className="text-[#009689]">*</span>
                </label>
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  required
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-3 text-sm text-slate-900 transition-all placeholder:text-slate-400 focus:border-[#009689] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#009689]/10"
                  placeholder="jane.doe@example.com"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Phone Number
                </label>
                <input
                  type="tel"
                  name="phone"
                  value={formData.phone}
                  onChange={handleChange}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-3 text-sm text-slate-900 transition-all placeholder:text-slate-400 focus:border-[#009689] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#009689]/10"
                  placeholder="+1 (555) 000-0000"
                />
              </div>

              <div>
                <label
                  htmlFor="experienceYears"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-700"
                >
                  Total experience (years)
                </label>

                <input
                  id="experienceYears"
                  type="number"
                  min="0"
                  step="any"
                  value={experienceYears}
                  onChange={(event) =>
                    setExperienceYears(event.currentTarget.value)
                  }
                  placeholder="e.g. 8"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="skills"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-700"
                >
                  Skills
                </label>

                <textarea
                  id="skills"
                  rows={3}
                  value={skillsText}
                  onChange={(event) => setSkillsText(event.currentTarget.value)}
                  placeholder="Enter skills separated by commas"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm"
                />
              </div>

              <fieldset className="space-y-3">
                <legend className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Work experience
                </legend>

                {workExperience.map((entry) => (
                  <div
                    key={entry.id}
                    className="space-y-3 rounded-xl border border-slate-200 p-4"
                  >
                    <div className="grid gap-3 sm:grid-cols-2">
                      {(
                        [
                          [
                            "company",
                            "Company name",
                            "e.g. Tradexa Technologies",
                          ],
                          [
                            "jobTitle",
                            "Job title",
                            "e.g. Senior Frontend Developer",
                          ],
                          ["startDate", "Start date", "e.g. 2020 or Apr 2020"],
                          ["endDate", "End date", "e.g. 2026 or Present"],
                        ] as const
                      ).map(([field, label, placeholder]) => (
                        <label
                          key={field}
                          className="block text-sm text-slate-700"
                        >
                          {label}
                          <input
                            type="text"
                            value={entry[field]}
                            placeholder={placeholder}
                            onChange={(event) => {
                              const value = event.currentTarget.value;

                              setWorkExperience((previous) =>
                                previous.map((row) =>
                                  row.id === entry.id
                                    ? { ...row, [field]: value }
                                    : row,
                                ),
                              );
                            }}
                            className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"
                          />
                        </label>
                      ))}
                    </div>

                    {(workExperience.length > 1 ||
                      [
                        entry.company,
                        entry.jobTitle,
                        entry.startDate,
                        entry.endDate,
                      ].some((value) => value.trim() !== "")) && (
                      <button
                        type="button"
                        onClick={() => {
                          const blank = createWorkEntry();
                          setWorkExperience((previous) =>
                            previous.length === 1
                              ? [blank]
                              : previous.filter((row) => row.id !== entry.id),
                          );
                        }}
                        className="text-sm text-rose-700 underline"
                      >
                        {workExperience.length === 1
                          ? "Clear company"
                          : "Remove company"}
                      </button>
                    )}
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() => {
                    const blank = createWorkEntry();
                    setWorkExperience((previous) => [...previous, blank]);
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold"
                >
                  Add company
                </button>
              </fieldset>

              <fieldset className="space-y-3">
                <legend className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Education
                </legend>

                {education.map((entry) => (
                  <div
                    key={entry.id}
                    className="space-y-3 rounded-xl border border-slate-200 p-4"
                  >
                    <div className="grid gap-3 sm:grid-cols-2">
                      {(
                        [
                          [
                            "qualification",
                            "Degree or qualification",
                            "e.g. MCA",
                          ],
                          [
                            "institution",
                            "University or institution",
                            "e.g. Bharati Vidyapeeth University",
                          ],
                          ["startYear", "Start year", "e.g. 2016"],
                          ["endYear", "End year", "e.g. 2018 or Ongoing"],
                        ] as const
                      ).map(([field, label, placeholder]) => (
                        <label
                          key={field}
                          className="block text-sm text-slate-700"
                        >
                          {label}
                          <input
                            type="text"
                            value={entry[field]}
                            placeholder={placeholder}
                            onChange={(event) => {
                              const value = event.currentTarget.value;

                              setEducation((previous) =>
                                previous.map((row) =>
                                  row.id === entry.id
                                    ? { ...row, [field]: value }
                                    : row,
                                ),
                              );
                            }}
                            className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"
                          />
                        </label>
                      ))}
                    </div>

                    {(education.length > 1 ||
                      [
                        entry.qualification,
                        entry.institution,
                        entry.startYear,
                        entry.endYear,
                      ].some((value) => value.trim() !== "")) && (
                      <button
                        type="button"
                        onClick={() => {
                          const blank = createEducationEntry();
                          setEducation((previous) =>
                            previous.length === 1
                              ? [blank]
                              : previous.filter((row) => row.id !== entry.id),
                          );
                        }}
                        className="text-sm text-rose-700 underline"
                      >
                        {education.length === 1
                          ? "Clear qualification"
                          : "Remove qualification"}
                      </button>
                    )}
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() => {
                    const blank = createEducationEntry();
                    setEducation((previous) => [...previous, blank]);
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold"
                >
                  Add education
                </button>
              </fieldset>

              {(
                [
                  {
                    name: "portfolioUrl",
                    label: "Portfolio URL",
                    placeholder: "https://yourportfolio.com",
                  },
                  {
                    name: "linkedinUrl",
                    label: "LinkedIn profile URL",
                    placeholder: "https://www.linkedin.com/in/username",
                  },
                  {
                    name: "githubUrl",
                    label: "GitHub profile URL",
                    placeholder: "https://github.com/username",
                  },
                ] as const
              ).map(({ name, label, placeholder }) => (
                <div key={name}>
                  <label
                    htmlFor={name}
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-700"
                  >
                    {label}
                  </label>

                  <input
                    id={name}
                    name={name}
                    type="url"
                    pattern="https://.+"
                    title="Enter a full URL starting with https://"
                    value={profileLinks[name]}
                    placeholder={placeholder}
                    onInvalid={(event) => {
                      event.currentTarget.setCustomValidity(
                        `Enter a valid ${label} starting with https://`,
                      );
                    }}
                    onChange={(event) => {
                      const input = event.currentTarget;
                      input.setCustomValidity("");
                      const value = input.value;
                      setProfileLinks((previous) => ({
                        ...previous,
                        [name]: value,
                      }));
                    }}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#009689] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#009689]/10"
                  />
                </div>
              ))}

              {questions.length > 0 && (
                <section
                  className="space-y-5"
                  aria-labelledby="application-questions"
                >
                  {questions.map((question) => {
                    const name = `question-${question.id}`;
                    const label = `${question.label}${question.required ? " *" : " (optional)"}`;
                    const inputClass =
                      "mt-1 w-full rounded-lg border border-slate-200 px-3 py-2";

                    if (
                      question.type === "text" ||
                      question.type === "textarea"
                    ) {
                      return (
                        <div key={question.id}>
                          <label htmlFor={name} className="text-sm font-medium">
                            {label}
                          </label>

                          {question.type === "textarea" ? (
                            <textarea
                              id={name}
                              name={name}
                              rows={3}
                              required={question.required}
                              className={inputClass}
                            />
                          ) : (
                            <input
                              id={name}
                              name={name}
                              type="text"
                              required={question.required}
                              className={inputClass}
                            />
                          )}
                        </div>
                      );
                    }

                    return (
                      <fieldset key={question.id}>
                        <legend className="text-sm font-medium">{label}</legend>
                        {/* <p className="mb-2 text-xs text-slate-500">
                          {question.type === "radio"
                            ? "Choose one."
                            : "Choose one or more."}
                        </p> */}

                        <div className="flex flex-wrap gap-4">
                          {question.options.map((option) => (
                            <label
                              key={option}
                              className="flex items-center gap-2 text-sm"
                            >
                              <input
                                type={question.type}
                                name={name}
                                value={option}
                                required={
                                  question.type === "radio" && question.required
                                }
                                className="accent-teal-600"
                              />
                              {option}
                            </label>
                          ))}
                        </div>
                      </fieldset>
                    );
                  })}
                </section>
              )}

              <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-6">
                <button
                  type="button"
                  onClick={() => navigate(`/careers/jobs/${jobId}`)}
                  className="w-full sm:w-auto rounded-xl border border-slate-200 bg-white px-5 py-3 text-xs font-semibold text-slate-700 transition-all hover:bg-slate-50 active:scale-[0.98] sm:text-sm"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={loading || reading}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#009689] px-6 py-3 text-xs font-semibold text-white shadow-xs transition-all hover:bg-[#007a6f] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
                >
                  {loading ? (
                    <>
                      <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"></div>
                      <span>Submitting...</span>
                    </>
                  ) : (
                    "Submit Application"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}

export default PublicJobApplyPage;
