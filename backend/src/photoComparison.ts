import { distanceMeters, type Coordinate } from './geo.ts';

export interface VerifiedPhotoCandidate {
  id: string;
  url: string;
  originalName: string;
  capturedAt?: Date | string;
  coordinates?: Coordinate;
  verificationStatus: string;
}

export interface BeforeAfterPhoto {
  id: string;
  url: string;
  originalName: string;
  capturedAt: Date;
  coordinates: Coordinate;
}

export interface BeforeAfterPair {
  before: BeforeAfterPhoto;
  after: BeforeAfterPhoto;
}

function eligiblePhotos(photos: VerifiedPhotoCandidate[]): BeforeAfterPhoto[] {
  return photos.flatMap(photo => {
    const latitude = photo.coordinates?.latitude;
    const longitude = photo.coordinates?.longitude;
    const capturedAt = photo.capturedAt ? new Date(photo.capturedAt) : undefined;
    if (photo.verificationStatus !== 'VERIFIED' || typeof latitude !== 'number' || typeof longitude !== 'number'
      || !Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90
      || longitude < -180 || longitude > 180 || !capturedAt || !Number.isFinite(capturedAt.getTime())) return [];
    return [{ ...photo, capturedAt, coordinates: { latitude, longitude } }];
  });
}

export function selectLatestVerifiedPhoto(photos: VerifiedPhotoCandidate[]): BeforeAfterPhoto | null {
  return eligiblePhotos(photos).sort((a, b) => b.capturedAt.getTime() - a.capturedAt.getTime())[0] || null;
}

export function buildBeforeAfterPair(photos: VerifiedPhotoCandidate[], sameLocationRadiusMeters = 25): BeforeAfterPair | null {
  const eligible = eligiblePhotos(photos);

  const sorted = eligible.sort((a, b) => a.capturedAt.getTime() - b.capturedAt.getTime());
  let best: BeforeAfterPair | null = null;
  let bestSpan = -1;
  for (let beforeIndex = 0; beforeIndex < sorted.length - 1; beforeIndex++) {
    const before = sorted[beforeIndex]!;
    for (let afterIndex = beforeIndex + 1; afterIndex < sorted.length; afterIndex++) {
      const after = sorted[afterIndex]!;
      const span = after.capturedAt.getTime() - before.capturedAt.getTime();
      if (span <= bestSpan) continue;
      if (distanceMeters(before.coordinates, after.coordinates) > sameLocationRadiusMeters) continue;
      bestSpan = span;
      best = { before, after };
    }
  }
  return best;
}
