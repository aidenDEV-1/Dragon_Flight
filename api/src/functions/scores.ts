import { app } from '@azure/functions';
import { createSubmitScoreHandler } from '../handlers/submitScoreHandler';
import { getBestScoreRepository } from '../storage/tableBestScoreRepository';

app.http('submitScore', {
  methods: ['POST'],
  // Authentication is enforced by Static Web Apps; a function key would make SWA-proxied calls fail.
  authLevel: 'anonymous',
  route: 'scores', // exposed as /api/scores
  handler: createSubmitScoreHandler(getBestScoreRepository),
});
