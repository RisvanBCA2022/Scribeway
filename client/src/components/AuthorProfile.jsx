import T from 'prop-types';

export default function AuthorProfile({ author, heading: Heading = 'h2' }) {
  return <header className="author-profile">
    {author.profilePicture && <img src={author.profilePicture} alt="" width="64" height="64" referrerPolicy="no-referrer"/>}
    <div><Heading>{author.username}</Heading>{author.bio && <p>{author.bio}</p>}</div>
  </header>;
}

AuthorProfile.propTypes = { author:T.shape({ username:T.string, bio:T.string, profilePicture:T.string }).isRequired, heading:T.elementType };
