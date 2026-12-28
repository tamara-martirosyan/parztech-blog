const dateFormatter = new Intl.DateTimeFormat("hy-AM", {
  year: "numeric",
  month: "long",
  day: "numeric",
  // The server runs in UTC, where a post published after midnight is a day behind
  timeZone: "Asia/Yerevan",
});

export function formatDate(date: string) {
  return dateFormatter.format(new Date(date));
}

export function formatReadingTime(minutes: number) {
  return `${minutes} րոպե`;
}
