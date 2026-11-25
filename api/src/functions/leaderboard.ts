import { app } from '@azure/functions';
import { createLeaderboardHandler } from '../handlers/leaderboardHandler';
import { getBestScoreRepository } from '../storage/tableBestScoreRepository';

app.http('leaderboard', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'leaderboard', // exposed as /api/leaderboard
  handler: createLeaderboardHandler(getBestScoreRepository),
});
