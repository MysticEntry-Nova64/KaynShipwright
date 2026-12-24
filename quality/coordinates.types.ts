import { hullToImage, imageToHull, type HullPoint, type ImagePoint } from '../src/coordinate-spaces.ts';
import { degrees, radians, rotate } from '../src/transforms.ts';
declare const hull: HullPoint, image: ImagePoint;
const frame = { center: [5, 7], height: 20 };
imageToHull(frame, hullToImage(frame, hull));
rotate(1, 2, radians({ angle: 90 }));
// @ts-expect-error already in image space
hullToImage(frame, image);
// @ts-expect-error already in hull space
imageToHull(frame, hull);
// @ts-expect-error rotation requires radians
rotate(1, 2, degrees(90));
