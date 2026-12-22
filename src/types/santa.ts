export interface Participant {
  id: string;
  name: string;
  clue?: string;
}

export interface ExclusionRule {
  id: string;
  fromName: string;
  toName: string;
  bidirectional: boolean; // true: çift yönlü yasak, false: tek yönlü yasak
}

export interface DrawConfig {
  eventTitle: string;
  budget: string;
  deliveryDate: string;
  preventMutualPairs: boolean; // A -> B ve B -> A olmasını engeller
  participants: Participant[];
  exclusions: ExclusionRule[];
}

export interface DrawAssignment {
  giver: Participant;
  receiver: Participant;
}

export interface VerificationResult {
  valid: boolean;
  errors: string[];
}
