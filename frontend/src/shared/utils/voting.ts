import { submitVotes as apiSubmitVotes, refusalReason, type Ballot } from './api';

/**
 * Result of a vote submission attempt.
 */
export interface VoteSubmissionResult {
  /** Whether the submission succeeded */
  success: boolean;
  /** Status message to display */
  statusMessage: string;
}

/**
 * Error messages for different rejection reasons.
 */
export interface VoteErrorMessages {
  /** Message when player is not eligible to vote */
  notEligible: string;
  /** Message when player has already voted */
  alreadyVoted: string;
  /** Generic failure message */
  failed: string;
}


/**
 * Configuration for vote submission.
 */
export interface VoteSubmitConfig {
  /** Player ID */
  playerId: string;
  /** Access key from the invite URL */
  accessKey: string;
  /** Vote payload (array of word IDs or decision object) */
  payload: Ballot;
  /** Error messages for different failure reasons */
  errorMessages: VoteErrorMessages;
  /** Success message to display */
  successMessage: string;
}

/**
 * Handle vote submission to the server.
 * @param config Vote configuration.
 * @returns Result with success status and message.
 */
export async function handleVoteSubmit(
  config: VoteSubmitConfig
): Promise<VoteSubmissionResult> {
  try {
    const { ok, data } = await apiSubmitVotes(
      config.playerId,
      config.payload,
      config.accessKey
    );

    if (!ok) {
      const reason = refusalReason(data);
      const msg = reason === 'not_participant' || reason === 'not_eligible'
        ? config.errorMessages.notEligible
        : reason === 'already_voted'
          ? config.errorMessages.alreadyVoted
          : config.errorMessages.failed;
      return {
        success: false,
        statusMessage: msg,
      };
    }

    return {
      success: true,
      statusMessage: config.successMessage,
    };
  } catch {
    return {
      success: false,
      statusMessage: config.errorMessages.failed,
    };
  }
}
