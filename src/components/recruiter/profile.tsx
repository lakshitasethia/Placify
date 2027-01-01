"use client";
// What a recruiter sees of one student: verified skills, why each one counts, and public proof. Opening it is logged.
import { useApi } from "@/components/api-client";
import { External } from "@/components/icons";
import { kit } from "@/components/officer/kit";
import { roleName } from "@/components/student/labels";
import { Confidence, Loader } from "@/components/student/ui";
import s from "./recruiter.module.css";
import type { Profile } from "./types";

export default function StudentProfile({ id }: { id: string }) {
  const q = useApi<Profile>(`/api/recruiter/students/${id}`);
  return (
    <Loader q={q} label="Loading the profile…">
      {({ student, verifiedSkills }) => (
        <>
          <p className={kit.lead}>
            {[student.branch, student.batch && `${student.batch} batch`, student.cgpa !== null && `CGPA ${student.cgpa}`, student.target_role && `aiming for ${roleName(student.target_role)}`].filter(Boolean).join(", ")}
          </p>
          <h3 className={kit.panelSub}>Verified skills</h3>
          {verifiedSkills.length === 0 ? (
            <p className={kit.muted}>Nothing verified yet.</p>
          ) : (
            <ul className={s.skills}>
              {verifiedSkills.map((k) => (
                <li key={k.slug}>
                  <p className={s.skillHead}>
                    <strong>{k.name}</strong>
                    <Confidence value={k.confidence} state="verified" />
                  </p>
                  {k.summary && <p className={s.why}>{k.summary}</p>}
                  {k.evidence.map((e) => (
                    <a key={e.url} href={e.url!} target="_blank" rel="noopener noreferrer" className={s.proof}>
                      {e.title ?? "Open the proof"} <External size={13} />
                    </a>
                  ))}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Loader>
  );
}
