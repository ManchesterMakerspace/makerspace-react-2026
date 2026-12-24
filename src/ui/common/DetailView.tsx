// @ts-nocheck
import * as React from "react";
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import capitalize from "lodash-es/capitalize";
import Grid from "@mui/material/Grid";
import Typography from "@mui/material/Typography";
import Tabs from "@mui/material/Tabs";
import Tab from "@mui/material/Tab";
import LoadingOverlay from "ui/common/LoadingOverlay";

interface Resource {
  name: string;
  displayName?: string;
  content: JSX.Element;
}
interface OwnProps {
  title: React.ReactNode,
  basePath: string,
  information: JSX.Element,
  actionButtons: JSX.Element[],
  resources?: Resource[]
  activeResourceName?: string,
}

interface State {
  activeResource: Resource;
}

const sectionStyle = { border: 1, borderColor: "divider", borderRadius: 1, bgcolor: "background.paper", minWidth: 0 };

const DetailView: React.FC<OwnProps> = ({
  activeResourceName,
  resources,
  title,
  actionButtons,
  information,
}) => {
  const resourcesExist = Array.isArray(resources) && !!resources.length;
  // Store only the selection. Keeping a previous tab element here freezes
  // its props when a renewal or fob assignment updates the current member.
  const [selectedName, setSelectedName] = React.useState(activeResourceName);
  const activeResource = resourcesExist
    ? resources.find(item => item.name === selectedName) || resources[0]
    : undefined;
  const { resource } = useParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  React.useEffect(() => {
    resource && changeResource(resource);
  }, [resource]);

  const changeResource = React.useCallback((newActiveName?: string) => {
    const resourceLookupName = newActiveName || activeResourceName;
    if (resourcesExist) {
      const newResource = resourceLookupName && resources.find(resource => resource.name === resourceLookupName) || resources[0];
      if (newResource) {
        setSelectedName(newResource.name);
        if (resource !== newResource.name) {
          const hasSubpath = resources.some(resource => pathname.endsWith(`/${resource.name}`));
          const newPath = hasSubpath ? pathname.replace(/\/[^\/]*$/, `/${newResource.name}`) : `${pathname}/${newResource.name}`;
          navigate(newPath);
        }        
      }
    }
  }, [activeResourceName, resources]);

  const onTabChange = React.useCallback((_: React.ChangeEvent<{}>, value: string) => {
    changeResource(value);
  }, [changeResource]);

  return (
    <Grid container spacing={3} justifyContent="center">
      <Grid size={{ xs: 12, md: 10 }}>
        <Typography id="detail-view-title" component="h1" gutterBottom variant="h6">{title}</Typography>
        <Grid container spacing={1}>{actionButtons}</Grid>
      </Grid>
      <Grid size={{ xs: 12, md: 10 }} sx={{ ...sectionStyle, p: { xs: 1.5, sm: 2 } }}>
        {information}
      </Grid>
      {resourcesExist && (
        <Grid size={{ xs: 12, md: 10 }} sx={{ ...sectionStyle, mt: 1 }}>
        {activeResource && (
          <>
            {resources.length > 1 && (<Tabs variant="scrollable" scrollButtons="auto" aria-label="Details"
              value={activeResource.name}
              indicatorColor="primary"
              textColor="primary"
              sx={{ borderBottom: 1, borderColor: "divider" }}
              onChange={onTabChange}
            >
              {resources.map(resource => {
                return (
                  <Tab
                    id={`${resource.name}-tab`}
                    aria-controls={resource.name === activeResource.name ? resource.name + "-panel" : undefined}
                    label={resource.displayName || capitalize(resource.name)}
                    value={resource.name}
                    key={resource.name}
                  />
                );
              })}
            </Tabs>)}
            <div style={{ padding: 12 }} id={activeResource.name + "-panel"} role={resources.length > 1 ? "tabpanel" : undefined}
              aria-labelledby={resources.length > 1 ? activeResource.name + "-tab" : undefined}>
              {activeResource.content}
            </div>
          </>
        ) || <LoadingOverlay id="detail-view"/>}
      </Grid>
      )}
    </Grid>
  );
};

export default DetailView;
