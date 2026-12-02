import {createAdminPage} from '@next-content-cms/next/admin';
import config from '../../../../cms.config';
import {components} from '../../../../cms/generated/client-map';
export default createAdminPage(config, {}, components);
