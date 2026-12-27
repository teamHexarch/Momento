// Takes an address off the do-not-email list (services/emailSuppression.js), for someone whose mailbox works again:
//   sudo docker compose exec api node scripts/unsuppressEmail.js ann@example.com
// SES keeps a list of its own: remove the address there too (SES > Suppression list).
import mongoose from 'mongoose';
import { config } from '../src/config/env.js';
import { unsuppress, addressId } from '../src/services/emailSuppression.js';

const address = process.argv[2];
if (!addressId(address)) { console.error('Say which address: node scripts/unsuppressEmail.js ann@example.com'); process.exit(2); }
await mongoose.connect(config.mongoUri);
console.log(await unsuppress(address) ? 'Taken off the list: this address is emailed again.' : 'This address wasn’t on the list.');
await mongoose.disconnect();
