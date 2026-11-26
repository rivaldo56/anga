import { createTrendReference } from "@/app/actions/research";

export function TrendReferenceForm({ schools, error }: { schools: Array<{ id: string; name: string }>; error?: string }) {
  return <form className="form" action={createTrendReference}>{error && <p className="alert" role="alert">{error}</p>}
    <section className="card"><h2>Source</h2><div className="form-grid">
      <label>School<select name="schoolId" required defaultValue=""><option value="" disabled>Select a school</option>{schools.map(school => <option key={school.id} value={school.id}>{school.name}</option>)}</select></label>
      <label>Content URL<input name="sourceUrl" type="url" required placeholder="https://youtube.com/watch?v=..." /></label>
      <label>Title<input name="title" required maxLength={240} /></label><label>Creator or publisher<input name="creatorName" maxLength={160} /></label>
      <label>Publication date<input name="publicationDate" type="date" /></label><label>Duration in seconds<input name="durationSeconds" type="number" min="1" /></label><label>Thumbnail URL<input name="thumbnailUrl" type="url" /></label>
    </div><label>Description<textarea name="description" maxLength={2000} /></label></section>
    <section className="card"><h2>Classification</h2><div className="form-grid">
      <label>Category<input name="category" required placeholder="Science experiments" /></label><label>Age group<input name="ageGroup" placeholder="8–12" /></label>
      <label>Format<input name="contentFormat" placeholder="Animation" /></label><label>Subject<input name="subject" placeholder="Science" /></label><label>Topic<input name="topic" placeholder="Weather" /></label>
      <label>Views, if public<input name="views" type="number" min="0" /></label><label>Likes, if public<input name="likes" type="number" min="0" /></label><label>Comments, if public<input name="comments" type="number" min="0" /></label><label>Shares, if public<input name="shares" type="number" min="0" /></label>
    </div></section><p className="field-help">Enter only public metadata you can verify. Anga does not scrape the source or invent missing engagement metrics.</p><button className="button" type="submit">Save reference</button>
  </form>;
}
