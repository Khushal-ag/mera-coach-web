export type CoachLoginInput = {
  userName: string;
  password: string;
};

/** Matches meracoachapi LoginResponseObj (camelCase JSON). */
export type CoachLoginResult = {
  token?: string;
  coachId?: number;
  coachCode?: string;
  fullName?: string;
  email?: string;
  mobile?: string;
  profileUrl?: string;
  validUpto?: string;
  /** The API's own setting: whether plans exist for this deployment. */
  subscriptionRequired?: boolean;
  countryCd?: string;
  userName?: string;
  userType?: string;
};
