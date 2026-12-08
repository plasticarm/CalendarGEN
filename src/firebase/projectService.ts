import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './config';
import { CalendarProject, MonthLayout } from '../types/calendar';
import { createMonthLayout, ensureProjectPages } from '../data/presets';

export interface CloudProjectSummary {
  id: string;
  title: string;
  year: number;
  format: CalendarProject['format'];
  orientation: CalendarProject['orientation'];
  paperSize: CalendarProject['paperSize'];
  updatedAt: number;
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned && VALID_ID_REGEX.test(cleaned) ? cleaned : `proj_${Date.now().toString(36)}`;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/** Recursively strips undefined values from plain objects/arrays without mangling Firestore FieldValue sentinels */
function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Number.isFinite(n) ? n : min));
}

export async function upsertUserProfile(uid: string, displayName: string): Promise<void> {
  const safeUid = sanitizeId(uid);
  const path = `users/${safeUid}`;
  const ref = doc(db, 'users', safeUid);
  const safeName = (displayName || 'Studio User').trim().slice(0, 100) || 'Studio User';

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        displayName: safeName,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: safeUid,
        displayName: safeName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listUserProjects(uid: string): Promise<CloudProjectSummary[]> {
  const path = 'projects';
  try {
    const q = query(
      collection(db, 'projects'),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const updated = data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : Date.now();
      return {
        id: d.id,
        title: String(data.title || 'Untitled Calendar'),
        year: Number(data.year || 2027),
        format: data.format || 'spiral-wall',
        orientation: data.orientation || 'vertical',
        paperSize: data.paperSize || 'letter',
        updatedAt: updated,
      };
    });
  } catch (error) {
    // Fallback without orderBy if composite index is still building
    try {
      const fallbackQ = query(collection(db, 'projects'), where('ownerId', '==', uid), limit(25));
      const snap = await getDocs(fallbackQ);
      return snap.docs
        .map((d) => {
          const data = d.data();
          const updated = data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : Date.now();
          return {
            id: d.id,
            title: String(data.title || 'Untitled Calendar'),
            year: Number(data.year || 2027),
            format: data.format || 'spiral-wall',
            orientation: data.orientation || 'vertical',
            paperSize: data.paperSize || 'letter',
            updatedAt: updated,
          };
        })
        .sort((a, b) => b.updatedAt - a.updatedAt);
    } catch (innerError) {
      handleFirestoreError(innerError, OperationType.LIST, path);
    }
  }
}

function monthIndexToDocId(mIdx: number): string {
  if (mIdx === 12) return 'sheet';
  if (mIdx === 13) return 'cover';
  if (mIdx === 14) return 'back';
  return `m${mIdx}`;
}

function buildMonthPayload(projectId: string, ownerId: string, month: MonthLayout) {
  return {
    ...stripUndefined({
      projectId,
      ownerId,
      monthIndex: clamp(month.monthIndex, 0, 14),
      layoutPreset: String(month.layoutPreset || 'editorial-top').slice(0, 40),
      useGlobalStyle: Boolean(month.useGlobalStyle),
      style: month.style,
      photoBlock: {
        ...month.photoBlock,
        caption: String(month.photoBlock.caption || '').slice(0, 160),
      },
      gridBlock: month.gridBlock,
      headerBlock: {
        ...month.headerBlock,
        subtitle: String(month.headerBlock.subtitle || '').slice(0, 160),
      },
      cellEntries: month.cellEntries || {},
      ornaments: (month.ornaments || []).slice(0, 20),
      customHolidays: (month.customHolidays || []).slice(0, 20),
      ...(month.coverElements ? { coverElements: month.coverElements.slice(0, 30) } : {}),
      ...(month.thumbnailGrid ? { thumbnailGrid: month.thumbnailGrid } : {}),
    }),
    updatedAt: serverTimestamp(),
  };
}

export async function saveProjectToCloud(
  project: CalendarProject,
  dirtyMonths?: number[]
): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in to sync projects to the cloud.');

  const projectId = sanitizeId(project.id);
  const projectPath = `projects/${projectId}`;
  const projectRef = doc(db, 'projects', projectId);

  const baseFields = {
    ...stripUndefined({
      title: (project.title.trim() || 'Untitled Calendar').slice(0, 120),
      year: clamp(Math.round(project.year), 1900, 2200),
      format: project.format,
      orientation: project.orientation,
      paperSize: project.paperSize,
      customWidthMm: clamp(project.customWidthMm, 50, 1000),
      customHeightMm: clamp(project.customHeightMm, 50, 1000),
      weekStart: project.weekStart,
      holidayRegion: project.holidayRegion,
      marginMm: clamp(project.marginMm, 0, 50),
      bleedMm: clamp(project.bleedMm, 0, 15),
      showCropMarks: Boolean(project.showCropMarks),
      showSpiralHoles: Boolean(project.showSpiralHoles),
      globalTheme: project.globalTheme,
    }),
    updatedAt: serverTimestamp(),
  };

  let existsInCloud = false;
  try {
    const existingSnap = await getDoc(projectRef);
    existsInCloud = existingSnap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, projectPath);
  }

  let isNewProject = !existsInCloud;
  try {
    if (existsInCloud) {
      await updateDoc(projectRef, baseFields);
    } else {
      await setDoc(projectRef, {
        ownerId: uid,
        ...baseFields,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNewProject ? OperationType.CREATE : OperationType.UPDATE, projectPath);
  }

  // Write months & covers after parent exists so Master Gate succeeds
  const monthIndices =
    isNewProject || !dirtyMonths || dirtyMonths.length === 0
      ? Object.keys(project.months).map(Number)
      : dirtyMonths;

  // Save pages in small batches of 4 to stay well within payload limits
  for (let i = 0; i < monthIndices.length; i += 4) {
    const chunk = monthIndices.slice(i, i + 4);
    const batch = writeBatch(db);
    for (const mIdx of chunk) {
      const mData = project.months[mIdx];
      if (!mData) continue;
      const monthId = monthIndexToDocId(mIdx);
      const mRef = doc(db, 'projects', projectId, 'months', monthId);
      batch.set(mRef, buildMonthPayload(projectId, uid, mData));
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${projectPath}/months`);
    }
  }

  return projectId;
}

export async function loadProjectWithMonths(projectId: string): Promise<CalendarProject | null> {
  const uid = auth.currentUser?.uid;
  if (!uid) return null;
  const safeId = sanitizeId(projectId);
  const projectPath = `projects/${safeId}`;

  try {
    const projSnap = await getDoc(doc(db, 'projects', safeId));
    if (!projSnap.exists()) return null;
    const pData = projSnap.data();

    const monthsQ = query(
      collection(db, 'projects', safeId, 'months'),
      where('ownerId', '==', uid),
      limit(20)
    );
    const monthsSnap = await getDocs(monthsQ);
    const months: Record<number, MonthLayout> = {};

    monthsSnap.forEach((docSnap) => {
      const d = docSnap.data();
      const idx = Number(d.monthIndex);
      if (idx >= 0 && idx <= 14) {
        months[idx] = {
          monthIndex: idx,
          layoutPreset: d.layoutPreset,
          useGlobalStyle: Boolean(d.useGlobalStyle),
          style: d.style,
          photoBlock: d.photoBlock,
          headerBlock: d.headerBlock,
          gridBlock: d.gridBlock,
          cellEntries: d.cellEntries || {},
          ornaments: Array.isArray(d.ornaments) ? d.ornaments : [],
          customHolidays: Array.isArray(d.customHolidays) ? d.customHolidays : [],
          ...(Array.isArray(d.coverElements) ? { coverElements: d.coverElements } : {}),
          ...(d.thumbnailGrid ? { thumbnailGrid: d.thumbnailGrid } : {}),
        };
      }
    });

    // Ensure all 15 slots exist (0..11 + 12 single-sheet + 13 front cover + 14 back cover)
    for (let m = 0; m <= 12; m++) {
      if (!months[m]) {
        months[m] = createMonthLayout(
          m,
          m === 12 ? 'single-sheet' : pData.format,
          pData.orientation,
          pData.globalTheme
        );
      }
    }

    return ensureProjectPages({
      id: safeId,
      ownerId: pData.ownerId,
      title: pData.title,
      year: Number(pData.year),
      format: pData.format,
      orientation: pData.orientation,
      paperSize: pData.paperSize,
      customWidthMm: Number(pData.customWidthMm),
      customHeightMm: Number(pData.customHeightMm),
      weekStart: pData.weekStart,
      holidayRegion: pData.holidayRegion,
      marginMm: Number(pData.marginMm),
      bleedMm: Number(pData.bleedMm),
      showCropMarks: Boolean(pData.showCropMarks),
      showSpiralHoles: Boolean(pData.showSpiralHoles),
      globalTheme: pData.globalTheme,
      months,
      createdAt: pData.createdAt instanceof Timestamp ? pData.createdAt.toMillis() : Date.now(),
      updatedAt: pData.updatedAt instanceof Timestamp ? pData.updatedAt.toMillis() : Date.now(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, projectPath);
  }
}

export async function deleteProjectFromCloud(projectId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const safeId = sanitizeId(projectId);
  const projectPath = `projects/${safeId}`;

  try {
    const monthsQ = query(
      collection(db, 'projects', safeId, 'months'),
      where('ownerId', '==', uid),
      limit(20)
    );
    const monthsSnap = await getDocs(monthsQ);
    if (!monthsSnap.empty) {
      const batch = writeBatch(db);
      monthsSnap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
    await deleteDoc(doc(db, 'projects', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, projectPath);
  }
}
