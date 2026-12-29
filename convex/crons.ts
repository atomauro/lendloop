import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval(
  "checkLoanDeadlines",
  { hours: 6 },
  internal.loans.checkLoanDeadlines,
  {},
);

export default crons;
