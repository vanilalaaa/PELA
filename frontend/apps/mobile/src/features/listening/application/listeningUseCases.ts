import type { ListeningRepository } from './ListeningRepository';

export type ListeningUseCases = ListeningRepository;

export function createListeningUseCases(repo: ListeningRepository): ListeningUseCases {
  return {
    listTopics: (level) => repo.listTopics(level),
    listClips: (topic, level) => repo.listClips(topic, level),
    getClip: (id) => repo.getClip(id),
    submit: (input) => repo.submit(input),
  };
}
