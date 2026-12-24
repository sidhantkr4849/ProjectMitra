import test from 'node:test';
import assert from 'node:assert/strict';
import { distanceMeters, verifyDistance } from '../geo.ts';

test('distance is zero for matching GPS coordinates',()=>{assert.equal(distanceMeters({latitude:28.6,longitude:77.2},{latitude:28.6,longitude:77.2}),0)});
test('distance calculation distinguishes a nearby and a remote site',()=>{const nearby=distanceMeters({latitude:28.6,longitude:77.2},{latitude:28.601,longitude:77.2});const remote=distanceMeters({latitude:28.6,longitude:77.2},{latitude:19.0,longitude:72.8});assert.ok(nearby>100&&nearby<120);assert.ok(remote>1000000)});
test('location threshold labels site positions without claiming accuracy proof',()=>{assert.equal(verifyDistance(180,250),'VERIFIED');assert.equal(verifyDistance(251,250),'OUTSIDE_RADIUS')});
