import loadingGif from "../../assets/img/loading.gif";
import "../../assets/css/Loading.css";

function Loading({ message = "Loading..." }) {
  return (
    <div className="loading-overlay" role="status" aria-live="polite">
      <img src={loadingGif} alt="" />
      <span>{message}</span>
    </div>
  );
}

export default Loading;