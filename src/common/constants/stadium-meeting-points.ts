export interface StadiumMeetingPoint {
  venueId: string;
  venueName: string;
  address: string;
  coordinates: { lat: number; lng: number };
  instructions: string;
}

export const STADIUM_MEETING_POINTS: StadiumMeetingPoint[] = [
  {
    venueId: 'lumen-field',
    venueName: 'Lumen Field',
    address: '1st Ave S & S Royal Brougham Way',
    coordinates: { lat: 47.5917, lng: -122.3316 },
    instructions: 'Near Silver Cloud Hotel, 2 blocks south of main entrance',
  },
  {
    venueId: 't-mobile-park',
    venueName: 'T-Mobile Park',
    address: 'S Atlantic St & 1st Ave S',
    coordinates: { lat: 47.5913, lng: -122.3321 },
    instructions: 'South of the ballpark, near parking garage exit',
  },
  {
    venueId: 'climate-pledge',
    venueName: 'Climate Pledge Arena',
    address: 'Thomas St & Taylor Ave N',
    coordinates: { lat: 47.6221, lng: -122.354 },
    instructions: 'East side of arena, near Mercer St entrance',
  },
];

export function getMeetingPointForVenue(
  venueId: string,
): StadiumMeetingPoint | null {
  return STADIUM_MEETING_POINTS.find((mp) => mp.venueId === venueId) || null;
}
