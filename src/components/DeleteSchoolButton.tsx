"use client";

import { deleteSchool } from "@/app/actions/schools";

export function DeleteSchoolButton({ schoolId, schoolName }: { schoolId: string; schoolName: string }) {
  return <form action={deleteSchool.bind(null, schoolId)} onSubmit={(event) => {
    if (!window.confirm(`Delete ${schoolName}? This permanently removes the school and its stored brand assets.`)) event.preventDefault();
  }}><button className="button danger" type="submit">Delete school</button></form>;
}
