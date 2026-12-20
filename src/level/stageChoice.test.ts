import { describe, expect, it } from 'vitest';
import { chosenStage, playerStages, stepStage } from './stageChoice';
import { TRACKS, type TrackEntry } from './tracks';

const stage = (id: string, devOnly = false): TrackEntry => ({ id, name: id, text: '', devOnly });
const stages = [stage('one'), stage('two'), stage('three')];

describe('playerStages', () => {
  it('offers every stage but those only for testing, in order', () => {
    const offered = playerStages([stage('one'), stage('test', true), stage('two')]);
    expect(offered.map((s) => s.id)).toEqual(['one', 'two']);
  });

  it('offers the first and second stages, and not the test straight', () => {
    expect(playerStages(TRACKS).map((s) => s.id)).toEqual(['first', 'second']);
  });
});

describe('chosenStage', () => {
  it('is the stage chosen last time', () => {
    expect(chosenStage(stages, 'two').id).toBe('two');
  });

  it('is the first stage when none was chosen, or the one chosen is gone', () => {
    expect(chosenStage(stages, null).id).toBe('one');
    expect(chosenStage(stages, 'gone').id).toBe('one');
  });
});

describe('stepStage', () => {
  it('moves to the next or the previous stage', () => {
    expect(stepStage(stages, 'one', 1).id).toBe('two');
    expect(stepStage(stages, 'three', -1).id).toBe('two');
  });

  it('goes round from the last to the first, and back', () => {
    expect(stepStage(stages, 'three', 1).id).toBe('one');
    expect(stepStage(stages, 'one', -1).id).toBe('three');
  });

  it('starts from the first stage when the current one is not in the list', () => {
    expect(stepStage(stages, 'gone', 1).id).toBe('two');
  });
});
