import * as React from "react";
import CircularProgress from "@mui/material/CircularProgress";

interface LoadingProps {
  id?: string;
  contained?: boolean;
}
const LoadingOverlay: React.FC<LoadingProps> = (props) => {
  const id = props.id ? props.id + "-loading" : undefined;
  return (
    <div id={id} className="loading-overlay" style={props.contained ? {position: "relative"} : undefined}>
      <div className="spinner-container">
        <CircularProgress aria-label="Loading" />
      </div>
    </div>
  )
}

export default LoadingOverlay;

export function withLoading<Props, State>(
  WrappedComponent: React.FunctionComponent<Props> | React.ComponentClass<Props, State>,
  loadingId?: string,
) {

  return class extends React.Component<Props & { loading?: boolean }, State> {
    render() {
      return (
        <div style={{ position: "relative" }}>
          {this.props.loading && <LoadingOverlay id={loadingId}/>}
          <WrappedComponent {...this.props} />
        </div>
      ) 
      
    }
  }
}
