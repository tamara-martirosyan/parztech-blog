/** Winter decorations only show from 1 December to 15 January */
export function isSnowSeason(date = new Date()) {
  const month = date.getMonth();
  return month === 11 || (month === 0 && date.getDate() <= 15);
}
