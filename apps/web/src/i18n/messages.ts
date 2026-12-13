import type { SupportedLocale } from "@navisure/shared-config";
import bnMessages from "../../messages/bn.json";
import enMessages from "../../messages/en.json";
import guMessages from "../../messages/gu.json";
import hiMessages from "../../messages/hi.json";
import knMessages from "../../messages/kn.json";
import mlMessages from "../../messages/ml.json";
import mrMessages from "../../messages/mr.json";
import taMessages from "../../messages/ta.json";
import teMessages from "../../messages/te.json";

export type AppMessages = typeof enMessages;

export const LOCALE_MESSAGES: Record<SupportedLocale, AppMessages> = {
  en: enMessages,
  hi: hiMessages as AppMessages,
  te: teMessages as AppMessages,
  ta: taMessages as AppMessages,
  kn: knMessages as AppMessages,
  ml: mlMessages as AppMessages,
  bn: bnMessages as AppMessages,
  mr: mrMessages as AppMessages,
  gu: guMessages as AppMessages,
};
