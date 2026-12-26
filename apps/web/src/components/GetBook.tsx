import type { Edition, Work } from "@whatbook/shared";
import { AMAZON_TAG } from "@whatbook/shared/src/phrases";
import { AmazonLink, AmazonNotice } from "./AmazonLink";
import { LibraryLink } from "./LibraryLink";

/** How to get a book they do not have: buying it first and large, borrowing it underneath. */
export function GetBook({ work, edition }: { work: Work; edition: Edition }) {
  return (
    <div className="get-book">
      <AmazonLink work={work} edition={edition} big />
      <LibraryLink work={work} edition={edition} />
      {AMAZON_TAG && <AmazonNotice />}
    </div>
  );
}
