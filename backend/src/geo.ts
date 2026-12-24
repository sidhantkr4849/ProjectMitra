export interface Coordinate { latitude:number; longitude:number }
export function distanceMeters(a:Coordinate,b:Coordinate):number {
 const rad=(n:number)=>n*Math.PI/180;const dLat=rad(b.latitude-a.latitude);const dLon=rad(b.longitude-a.longitude);
 const x=Math.sin(dLat/2)**2+Math.cos(rad(a.latitude))*Math.cos(rad(b.latitude))*Math.sin(dLon/2)**2;
 return 6371000*2*Math.atan2(Math.sqrt(x),Math.sqrt(1-x));
}
export function verifyDistance(distance:number,radius:number){return distance<=radius?'VERIFIED':'OUTSIDE_RADIUS'}
