'use server';

import { byId } from '../db';
import { writer } from '../auth';
import { checkUpload, deleteDocs, saveUpload } from '../files';
import { fail, isDate, NO_WRITE, nul, ok, optId, refresh, str, type ActionState } from './common';

/** Upload one important file (PDF / JPG / PNG / WebP), optionally tied to a project. */
export async function uploadImportantFile(_p: ActionState, fd: FormData): Promise<ActionState> {
  const user = await writer();
  if (!user) return fail(NO_WRITE);
  const title = str(fd, 'title');
  if (!title) return fail('Enter a file name / title.');
  const file = fd.get('file');
  if (!file || typeof file === 'string' || file.size === 0) return fail('Choose a PDF or image file.');
  const err0 = await checkUpload(file);
  if (err0) return fail(err0);
  const projectId = optId(fd, 'project_id');
  if (projectId && !(await byId('projects', projectId))) return fail('Project not found.');
  const date = str(fd, 'doc_date');
  if (date && !isDate(date)) return fail('Enter a valid date.');
  const err = await saveUpload(file, {
    project_id: projectId, kind: 'IMPORTANT', title, category: nul(str(fd, 'category')), doc_date: nul(date), remarks: nul(str(fd, 'remarks')), uploaded_by: user.name,
  });
  if (err) return fail(err);
  refresh('/important-files');
  return ok('File uploaded');
}

export async function deleteImportantFile(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  await deleteDocs({ id: optId(fd, 'id'), kind: 'IMPORTANT' });
  refresh('/important-files');
  return ok();
}