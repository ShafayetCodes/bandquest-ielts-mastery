import type { IeltsLesson, UserProgress } from '../types/ielts';

/** Follow curriculum order, then review the lowest previous score in this selection. */
export function nextLessonIn(lessons: IeltsLesson[], records: UserProgress['completedLessons']) {
  const firstNew = lessons.find((lesson) => !records[lesson.id]);
  return (
    firstNew ??
    lessons.reduce((best, lesson) =>
      records[lesson.id].accuracy < records[best.id].accuracy ? lesson : best
    )
  );
}

export function shortTitle(title: string) {
  return title.replace(/^(Part|Section|Task) \d+: /, '');
}

/** A stable, non-identical tile order even when the source bank contains the solution in order. */
export function tileOrder(size: number) {
  const positions = Array.from({ length: size }, (_, i) => i);
  return positions
    .filter((i) => i % 2)
    .reverse()
    .concat(positions.filter((i) => !(i % 2)));
}
