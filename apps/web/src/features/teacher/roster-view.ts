export interface RosterUserInput {
  id: string;
  name: string;
  email: string;
  teacherVisibility: boolean;
  cefrOverrides: Array<{ skill: string; level: string }>;
}

export interface TeacherRosterView {
  id: string;
  name: string;
  email: string;
  progressVisible: boolean;
  cefrOverrides: Array<{ skill: string; level: string }>;
}

export function toRosterView(user: RosterUserInput): TeacherRosterView {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    progressVisible: user.teacherVisibility,
    cefrOverrides: user.teacherVisibility ? user.cefrOverrides : [],
  };
}
