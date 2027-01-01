// Response shapes of the recruiter routes, taken from the backend so they can't drift.
import type { recruiterDrive, recruiterDrives, searchCandidates, studentProfile } from "@/lib/recruiter";

type Facts = "id" | "title" | "status" | "drive_date" | "rounds"; // untyped columns, named below
export type DriveCard = Omit<Awaited<ReturnType<typeof recruiterDrives>>[number], Facts> & { id: string; title: string | null; status: string | null; drive_date: string | null };
export type RecruiterDrive = Omit<Awaited<ReturnType<typeof recruiterDrive>>, Facts> & { id: string; title: string | null; status: string | null; drive_date: string | null; rounds: { name: string }[] | null };
export type Applicant = RecruiterDrive["applicants"][number];
export type SearchResult = Awaited<ReturnType<typeof searchCandidates>>;
export type Profile = Awaited<ReturnType<typeof studentProfile>>;
