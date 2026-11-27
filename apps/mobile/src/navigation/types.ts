export type MainTabParamList = {
  Learn: undefined;
  Review: undefined;
  Progress: undefined;
  Offline: undefined;
};

export type RootStackParamList = {
  MainTabs: undefined;
  LessonPlayer:
    | { mode: 'lesson'; lessonId: string; nodeId: string }
    | { mode: 'review'; exerciseIds: string[] };
};
