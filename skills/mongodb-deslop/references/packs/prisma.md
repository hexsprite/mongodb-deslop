# Prisma MongoDB

Prisma 7 has no MongoDB support and Prisma 8 uses a separate package, so the rest of this page applies to Prisma 6. Check the installed [MongoDB connector](https://www.prisma.io/docs/orm/v6/overview/databases/mongodb) and generated client together. Resolve mapped names and native ObjectId types on both sides of references. Test missing versus explicit null through raw documents and generated filters, including isSet where supported. Check how undefined is handled in this client version.

Trace emulated relations through nested writes and raw driver bypasses. Verify replica-set support for transactions. Inspect db push, separate backfill scripts and manual indexes rather than assuming a SQL migration history. Compare pre-existing documents with generated required fields and inspect actual partial indexes before accepting schema parity.
