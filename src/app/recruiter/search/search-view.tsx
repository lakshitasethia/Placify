"use client";
// Find students by verified skills, among those who agreed to share their profile with this company.
import { useState } from "react";
import { useApi } from "@/components/api-client";
import { kit, ScoreBar, SidePanel } from "@/components/officer/kit";
import StudentProfile from "@/components/recruiter/profile";
import r from "@/components/recruiter/recruiter.module.css";
import type { DriveCard, SearchResult } from "@/components/recruiter/types";
import SkillPicker from "@/components/student/skill-picker";
import { Loader, PageHeader, ui } from "@/components/student/ui";
import { BRANCHES } from "@/types/roles";

export default function SearchView() {
  const drives = useApi<DriveCard[]>("/api/recruiter/drives");
  const [skills, setSkills] = useState<string[]>([]);
  const [branch, setBranch] = useState("");
  const [drive, setDrive] = useState("");
  const [open, setOpen] = useState<{ id: string; name: string } | null>(null);
  const params = new URLSearchParams({ skills: skills.join(","), ...(branch && { branch }), ...(drive && { drive_id: drive }) });
  const q = useApi<SearchResult>(skills.length ? `/api/recruiter/search?${params}` : null);

  return (
    <>
      <PageHeader title="Find students" lede="Search by the skills you need. Only skills a student has proved count, and you only see students who agreed to share their profile with your company." />
      <div className={r.searchForm}>
        <div>
          <label className={ui.label} htmlFor="find-skills">
            Skills
          </label>
          <SkillPicker id="find-skills" value={skills} onChange={(v) => setSkills(v.slice(0, 10))} />
        </div>
        <div className={kit.filters}>
          <select className={kit.select} aria-label="Eligible for" value={drive} onChange={(e) => setDrive(e.target.value)}>
            <option value="">Any drive</option>
            {drives.data?.filter((d) => d.status !== "completed").map((d) => (
              <option key={d.id} value={d.id}>
                Eligible for {d.role ?? d.title}, {d.college}
              </option>
            ))}
          </select>
          <select className={kit.select} aria-label="Branch" value={branch} onChange={(e) => setBranch(e.target.value)}>
            <option value="">All branches</option>
            {BRANCHES.map((b) => (
              <option key={b}>{b}</option>
            ))}
          </select>
        </div>
      </div>
      {skills.length === 0 ? (
        <div className={ui.empty}>
          <strong>Pick a skill to start</strong>
          Add up to 10. Students who have proved the most of them come first.
        </div>
      ) : (
        <Loader q={q} label="Searching…">
          {(d) =>
            d.results.length === 0 ? (
              <div className={ui.empty}>
                <strong>Nobody matches yet</strong>
                No student who shares with your company has proved {skills.length === 1 ? "this skill" : "any of these skills"}{branch || drive ? " with these filters" : ""}.
              </div>
            ) : (
              <>
                <div className={kit.tableWrap}>
                  <table className={kit.table}>
                    <thead>
                      <tr>
                        <th>Student</th>
                        <th>Match</th>
                        <th>Why</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.results.map((x) => (
                        <tr key={x.id} data-click onClick={() => setOpen(x)}>
                          <td>
                            <button type="button" className={kit.rowLink} onClick={() => setOpen(x)}>
                              {x.name}
                            </button>
                            <span className={kit.sub}>{[x.branch, x.batch, x.cgpa !== null ? `CGPA ${x.cgpa}` : null].filter(Boolean).join(", ")}</span>
                          </td>
                          <td>
                            <ScoreBar score={x.matchPct} />
                          </td>
                          <td className={r.whyCell}>{x.why}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className={kit.note}>
                  {d.total > d.results.length ? `Showing the first ${d.results.length} of ${d.total}. ` : ""}
                  {d.sortExplanation}
                </p>
              </>
            )
          }
        </Loader>
      )}
      <SidePanel open={!!open} onClose={() => setOpen(null)} kicker="Student" title={open?.name ?? ""}>
        {open && <StudentProfile id={open.id} />}
      </SidePanel>
    </>
  );
}
